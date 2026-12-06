import prisma from '../config/prisma.js';

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;

// Parses salaryMin / salaryMax. Returns { data } or { error }.
// undefined → field omitted, null → cleared, otherwise must be a non-negative number.
const parseSalaries = ({ salaryMin, salaryMax }) => {
  const data = {};

  for (const [field, value] of Object.entries({ salaryMin, salaryMax })) {
    if (value === undefined) continue;
    if (value === null) {
      data[field] = null;
      continue;
    }

    const amount = Number(value);
    if (value === '' || typeof value === 'boolean' || !Number.isFinite(amount) || amount < 0) {
      return { error: `${field} must be a valid non-negative number or null` };
    }
    data[field] = amount;
  }

  return { data };
};

const salaryRangeError = (min, max) =>
  min !== null && min !== undefined && max !== null && max !== undefined && Number(min) > Number(max)
    ? 'salaryMin cannot be greater than salaryMax'
    : null;

export const getJobs = async (req, res) => {
  const jobs = await prisma.job.findMany({
    orderBy: {
      createdAt: 'desc',
    },
  });

  res.status(200).json({
    success: true,
    count: jobs.length,
    data: jobs,
  });
};

export const createJob = async (req, res) => {
  const {
    title,
    description,
    department,
    location,
    employmentType,
    salaryMin,
    salaryMax,
    recruiterId,
  } = req.body || {};

  // Basic validation
  if (!isNonEmptyString(title) || !isNonEmptyString(description) || !recruiterId) {
    return res.status(400).json({
      success: false,
      message: 'Title, description and recruiterId are required',
    });
  }

  const parsedRecruiterId = parseId(recruiterId);
  if (!parsedRecruiterId) {
    return res.status(400).json({
      success: false,
      message: 'recruiterId must be a positive integer',
    });
  }

  const salaries = parseSalaries({ salaryMin, salaryMax });
  if (salaries.error) {
    return res.status(400).json({
      success: false,
      message: salaries.error,
    });
  }

  const rangeError = salaryRangeError(salaries.data.salaryMin, salaries.data.salaryMax);
  if (rangeError) {
    return res.status(400).json({
      success: false,
      message: rangeError,
    });
  }

  const recruiter = await prisma.user.findUnique({
    where: { id: parsedRecruiterId },
  });

  if (!recruiter || recruiter.role !== 'recruiter') {
    return res.status(400).json({
      success: false,
      message: 'Valid recruiter not found',
    });
  }

  const job = await prisma.job.create({
    data: {
      title: title.trim(),
      description: description.trim(),
      department,
      location,
      employmentType,
      salaryMin: salaries.data.salaryMin ?? null,
      salaryMax: salaries.data.salaryMax ?? null,
      recruiterId: recruiter.id,
    },
  });

  res.status(201).json({
    success: true,
    message: 'Job created successfully',
    data: job,
  });
};

export const getJobById = async (req, res) => {
  const jobId = parseId(req.params.jobId);
  if (!jobId) {
    return res.status(400).json({
      success: false,
      message: 'Invalid job ID',
    });
  }

  const job = await prisma.job.findUnique({
    where: {
      id: jobId,
    },
  });

  if (!job) {
    return res.status(404).json({
      success: false,
      message: 'Job not found',
    });
  }

  res.status(200).json({
    success: true,
    data: job,
  });
};

export const updateJob = async (req, res) => {
  const jobId = parseId(req.params.jobId);
  if (!jobId) {
    return res.status(400).json({
      success: false,
      message: 'Invalid job ID',
    });
  }

  const {
    title,
    description,
    department,
    location,
    employmentType,
    salaryMin,
    salaryMax,
    status,
  } = req.body || {};

  for (const [field, value] of Object.entries({ title, description, status })) {
    if (value !== undefined && !isNonEmptyString(value)) {
      return res.status(400).json({
        success: false,
        message: `${field} must be a non-empty string`,
      });
    }
  }

  const data = {};
  for (const [field, value] of Object.entries({
    title: title?.trim(),
    description: description?.trim(),
    department,
    location,
    employmentType,
    status: status?.trim(),
  })) {
    if (value !== undefined) {
      data[field] = value;
    }
  }

  const salaries = parseSalaries({ salaryMin, salaryMax });
  if (salaries.error) {
    return res.status(400).json({
      success: false,
      message: salaries.error,
    });
  }
  Object.assign(data, salaries.data);

  if (Object.keys(data).length === 0) {
    return res.status(400).json({
      success: false,
      message: 'At least one job field must be provided',
    });
  }

  const existingJob = await prisma.job.findUnique({
    where: { id: jobId },
  });
  if (!existingJob) {
    return res.status(404).json({
      success: false,
      message: 'Job not found',
    });
  }

  // Validate the resulting range against existing values when only one side changes
  const rangeError = salaryRangeError(
    'salaryMin' in data ? data.salaryMin : existingJob.salaryMin,
    'salaryMax' in data ? data.salaryMax : existingJob.salaryMax
  );
  if (rangeError) {
    return res.status(400).json({
      success: false,
      message: rangeError,
    });
  }

  const updatedJob = await prisma.job.update({
    where: { id: jobId },
    data,
  });

  return res.status(200).json({
    success: true,
    message: 'Job updated successfully',
    data: updatedJob,
  });
};

export const deleteJob = async (req, res) => {
  const jobId = parseId(req.params.jobId);
  if (!jobId) {
    return res.status(400).json({
      success: false,
      message: 'Invalid job ID',
    });
  }

  const existingJob = await prisma.job.findUnique({
    where: { id: jobId },
  });
  if (!existingJob) {
    return res.status(404).json({
      success: false,
      message: 'Job not found',
    });
  }

  await prisma.job.delete({
    where: { id: jobId },
  });

  return res.status(200).json({
    success: true,
    message: 'Job deleted successfully',
  });
};
