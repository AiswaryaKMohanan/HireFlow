import prisma from '../src/config/prisma.js';
import bcrypt from 'bcryptjs';

const createAdmin = async () => {
  try {
    const hashedPassword = await bcrypt.hash('Admin@12345', 10);

    const admin = await prisma.user.create({
      data: {
        name: 'HireFlow Admin',
        email: 'admin@hireflow.com',
        passwordHash: hashedPassword,
        role: 'admin',
      },
    });

    console.log('Admin created:', admin.email);
  } catch (error) {
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
};

createAdmin();