import prisma from '../config/prisma.js';
import bcrypt from 'bcryptjs';
const VALID_ROLES = ['admin', 'recruiter'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Fields that are safe to return — never include passwordHash
const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  createdAt: true,
};

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const badRequest = (res, message) => res.status(400).json({ success: false, message });

const notFound = (res) => res.status(404).json({ success: false, message: 'User not found' });

// True when `user` is the only active admin left
const isLastActiveAdmin = async (user) => {
  if (user.role !== 'admin' || !user.active) return false;
  const activeAdmins = await prisma.user.count({ where: { role: 'admin', active: true } });
  return activeAdmins <= 1;
};

export const getUsers = async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: USER_SELECT,
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.status(200).json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (error) {
    next(error);
  }
};

export const getUserById = async (req, res, next) => {
  try {
    const userId = parseId(req.params.id);
    if (!userId) return badRequest(res, 'Invalid user ID');

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: USER_SELECT,
    });

    if (!user) return notFound(res);

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

export const updateUser = async (req, res, next) => {
  try {
    const userId = parseId(req.params.id);
    if (!userId) return badRequest(res, 'Invalid user ID');

    const { name, email, role, active } = req.body || {};

    if ([name, email, role, active].every((value) => value === undefined)) {
      return badRequest(res, 'At least one of name, email, role or active must be provided');
    }

    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      return badRequest(res, 'Name must be a non-empty string');
    }

    if (email !== undefined && (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()))) {
      return badRequest(res, 'Invalid email address');
    }

    if (role !== undefined && !VALID_ROLES.includes(role)) {
      return badRequest(res, 'Invalid role');
    }

    if (active !== undefined && typeof active !== 'boolean') {
      return badRequest(res, 'Active must be a boolean');
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!existingUser) return notFound(res);

    const isSelf = existingUser.id === req.user.userId;
    const losesAdmin = role !== undefined && role !== 'admin' && existingUser.role === 'admin';
    const getsDeactivated = active === false;

    if (isSelf && losesAdmin) {
      return badRequest(res, 'You cannot remove your own admin privileges');
    }

    if ((losesAdmin || getsDeactivated) && (await isLastActiveAdmin(existingUser))) {
      return badRequest(res, 'Cannot remove or deactivate the last active admin');
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        name: name?.trim(),
        email: email?.trim(),
        role,
        active,
      },
      select: USER_SELECT,
    });

    res.status(200).json({
      success: true,
      message: 'User updated successfully',
      data: updatedUser,
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'Email already exists',
      });
    }

    next(error);
  }
};

export const deactivateUser = async (req, res, next) => {
  try {
    const userId = parseId(req.params.id);
    if (!userId) return badRequest(res, 'Invalid user ID');

    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!existingUser) return notFound(res);

    if (!existingUser.active) {
      return res.status(409).json({
        success: false,
        message: 'User is already inactive',
      });
    }

    if (await isLastActiveAdmin(existingUser)) {
      return badRequest(res, 'Cannot remove or deactivate the last active admin');
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { active: false },
      select: USER_SELECT,
    });

    res.status(200).json({
      success: true,
      message: 'User deactivated successfully',
      data: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};

export const activateUser = async (req, res, next) => {
  try {
    const userId = parseId(req.params.id);
    if (!userId) return badRequest(res, 'Invalid user ID');

    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!existingUser) return notFound(res);

    if (existingUser.active) {
      return res.status(409).json({
        success: false,
        message: 'User is already active',
      });
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { active: true },
      select: USER_SELECT,
    });

    res.status(200).json({
      success: true,
      message: 'User activated successfully',
      data: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};


export const createUser = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body ?? {};

    if (!name || !email || !password || !role) {
      return badRequest(
        res,
        'Name, email, password and role are required'
      );
    }

    if (typeof name !== 'string' || !name.trim()) {
      return badRequest(res, 'Name must be a non-empty string');
    }

    if (
      typeof email !== 'string' ||
      !EMAIL_REGEX.test(email.trim())
    ) {
      return badRequest(res, 'Invalid email address');
    }

    if (typeof password !== 'string' || password.length < 8) {
      return badRequest(
        res,
        'Password must be at least 8 characters long'
      );
    }

    if (!VALID_ROLES.includes(role)) {
      return badRequest(res, 'Invalid role');
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        role,
      },
      select: USER_SELECT,
    });

    return res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: newUser,
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'Email already registered',
      });
    }

    next(error);
  }
};
