import prisma from '../config/prisma.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// Returns an error message if the email is invalid, otherwise null.
// `null` / undefined are allowed because email is optional.
const validateEmail = (email) => {
  if (email === undefined || email === null) return null;
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return 'Invalid email address';
  }
  return null;
};

// Checks whether another candidate already uses this email (case-insensitive)
const isEmailTaken = async (email, excludeId) => {
  const existing = await prisma.candidate.findFirst({
    where: {
      email: { equals: email, mode: 'insensitive' },
      ...(excludeId && { id: { not: excludeId } }),
    },
  });
  return Boolean(existing);
};

export const createCandidate = async (req, res) => {
  const { fullName, email, phone, passportNo, jobProfile } = req.body || {};
  const recruiterId = req.user.userId;

  if (typeof fullName !== 'string' || !fullName.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Full name is required',
    });
  }

  const emailError = validateEmail(email);
  if (emailError) {
    return res.status(400).json({
      success: false,
      message: emailError,
    });
  }

  const normalizedEmail = email ? email.trim().toLowerCase() : email;

  if (normalizedEmail && (await isEmailTaken(normalizedEmail))) {
    return res.status(409).json({
      success: false,
      message: 'A candidate with this email already exists',
    });
  }

  const candidate = await prisma.candidate.create({
    data: {
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone,
      passportNo,
      jobProfile,
      recruiterId,
    },
  });

  return res.status(201).json({
    success: true,
    message: 'Candidate created successfully',
    data: candidate,
  });
};

export const getCandidates = async (req, res) => {
  try {
    const recruiterId = req.user.userId;

    const candidates = await prisma.candidate.findMany({
      where: {
        recruiterId: recruiterId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.status(200).json({
      success: true,
      count: candidates.length,
      data: candidates,
    });
  } catch (error) {
    console.error('Get candidates error:', error);

    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

export const getCandidateById = async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const recruiterId = req.user.userId;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Invalid candidate ID',
      });
    }

    const candidate = await prisma.candidate.findFirst({
      where: {
        id: id,
        recruiterId: recruiterId,
      },
    });

    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found',
      });
    }

    res.status(200).json({
      success: true,
      data: candidate,
    });
  } catch (error) {
    console.error('Get candidate error:', error);

    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

export const deleteCandidateById = async (req, res) => {
  const id = parseId(req.params.id);

  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'Invalid candidate ID',
    });
  }

  // Only the owning recruiter can delete the candidate
  const candidate = await prisma.candidate.findFirst({
    where: { id, recruiterId: req.user.userId },
  });

  if (!candidate) {
    return res.status(404).json({
      success: false,
      message: 'Candidate not found',
    });
  }

  await prisma.candidate.delete({
    where: { id },
  });

  res.status(200).json({
    success: true,
    message: 'Candidate deleted successfully',
  });
};

export const updateCandidate = async (req, res) => {
  const id = parseId(req.params.id);

  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'Invalid candidate ID',
    });
  }

  const { fullName, email, phone, passportNo, jobProfile, stage } = req.body || {};

  if ([fullName, email, phone, passportNo, jobProfile, stage].every((v) => v === undefined)) {
    return res.status(400).json({
      success: false,
      message: 'At least one field must be provided',
    });
  }

  if (fullName !== undefined && (typeof fullName !== 'string' || !fullName.trim())) {
    return res.status(400).json({
      success: false,
      message: 'Full name must be a non-empty string',
    });
  }

  if (stage !== undefined && (typeof stage !== 'string' || !stage.trim())) {
    return res.status(400).json({
      success: false,
      message: 'Stage must be a non-empty string',
    });
  }

  const emailError = validateEmail(email);
  if (emailError) {
    return res.status(400).json({
      success: false,
      message: emailError,
    });
  }

  // Only the owning recruiter can update the candidate
  const existingCandidate = await prisma.candidate.findFirst({
    where: { id, recruiterId: req.user.userId },
  });

  if (!existingCandidate) {
    return res.status(404).json({
      success: false,
      message: 'Candidate not found',
    });
  }

  const normalizedEmail = email ? email.trim().toLowerCase() : email;

  if (normalizedEmail && (await isEmailTaken(normalizedEmail, id))) {
    return res.status(409).json({
      success: false,
      message: 'A candidate with this email already exists',
    });
  }

  const candidate = await prisma.candidate.update({
    where: { id },
    data: {
      fullName: fullName?.trim(),
      email: normalizedEmail,
      phone,
      passportNo,
      jobProfile,
      stage: stage?.trim(),
    },
  });

  res.status(200).json({
    success: true,
    message: 'Candidate updated successfully',
    data: candidate,
  });
};
