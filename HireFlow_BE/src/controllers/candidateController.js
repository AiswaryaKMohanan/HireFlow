
import prisma from '../config/prisma.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// Admin can access all candidates.
// Recruiter can access only their own candidates.
const getCandidateAccessFilter = (user) => {
  if (user.role === 'admin') {
    return {};
  }

  return { recruiterId: user.userId };
};

const validateEmail = (email) => {
  if (email === undefined || email === null) return null;

  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return 'Invalid email address';
  }

  return null;
};

const isEmailTaken = async (email, excludeId) => {
  const existing = await prisma.candidate.findFirst({
    where: {
      email: { equals: email, mode: 'insensitive' },
      ...(excludeId && { id: { not: excludeId } }),
    },
  });

  return Boolean(existing);
};

// Create candidate
export const createCandidate = async (req, res) => {
  try {
    const { fullName, email, phone, passportNo, jobProfile } = req.body || {};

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

    if (normalizedEmail && await isEmailTaken(normalizedEmail)) {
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
        recruiterId: req.user.userId,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Candidate created successfully',
      data: candidate,
    });
  } catch (error) {
    console.error('Create candidate error:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

// Get candidates
export const getCandidates = async (req, res) => {
  try {
    const candidates = await prisma.candidate.findMany({
      where: getCandidateAccessFilter(req.user),
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({
      success: true,
      count: candidates.length,
      data: candidates,
    });
  } catch (error) {
    console.error('Get candidates error:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

// Get candidate by ID
export const getCandidateById = async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Invalid candidate ID',
      });
    }

    const candidate = await prisma.candidate.findFirst({
      where: {
        id,
        ...getCandidateAccessFilter(req.user),
      },
    });

    if (!candidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: candidate,
    });
  } catch (error) {
    console.error('Get candidate error:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

// Update candidate
export const updateCandidate = async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Invalid candidate ID',
      });
    }

    const {
      fullName,
      email,
      phone,
      passportNo,
      jobProfile,
      stage,
    } = req.body || {};

    if ([fullName, email, phone, passportNo, jobProfile, stage].every(
      (value) => value === undefined
    )) {
      return res.status(400).json({
        success: false,
        message: 'At least one field must be provided',
      });
    }

    if (fullName !== undefined &&
      (typeof fullName !== 'string' || !fullName.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Full name must be a non-empty string',
      });
    }

    if (stage !== undefined &&
      (typeof stage !== 'string' || !stage.trim())) {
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

    const accessFilter = getCandidateAccessFilter(req.user);

    const existingCandidate = await prisma.candidate.findFirst({
      where: { id, ...accessFilter },
    });

    if (!existingCandidate) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found',
      });
    }

    const normalizedEmail = email ? email.trim().toLowerCase() : email;

    if (normalizedEmail && await isEmailTaken(normalizedEmail, id)) {
      return res.status(409).json({
        success: false,
        message: 'A candidate with this email already exists',
      });
    }

    const candidate = await prisma.candidate.update({
      where: { id },
      data: {
        ...(fullName !== undefined && { fullName: fullName.trim() }),
        ...(email !== undefined && { email: normalizedEmail }),
        ...(phone !== undefined && { phone }),
        ...(passportNo !== undefined && { passportNo }),
        ...(jobProfile !== undefined && { jobProfile }),
        ...(stage !== undefined && { stage: stage.trim() }),
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Candidate updated successfully',
      data: candidate,
    });
  } catch (error) {
    console.error('Update candidate error:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

// Delete candidate
export const deleteCandidateById = async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Invalid candidate ID',
      });
    }

    const candidate = await prisma.candidate.findFirst({
      where: {
        id,
        ...getCandidateAccessFilter(req.user),
      },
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

    return res.status(200).json({
      success: true,
      message: 'Candidate deleted successfully',
    });
  } catch (error) {
    console.error('Delete candidate error:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};
