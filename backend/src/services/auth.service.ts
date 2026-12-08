import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { envConfig } from "../config/env";
import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/errorHandler";
import { recordActivity } from "./activity.service";

export interface AuthTokenPayload {
  userId: string;
  email: string;
  name: string;
  role: string;
}

export interface AuthResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    createdAt: Date;
  };
}

function signAccessToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    expiresIn: envConfig.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, envConfig.JWT_SECRET, options);
}

export async function registerUser(
  name: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (existing) {
    throw new AppError("An account with this email already exists.", 409, "EMAIL_ALREADY_EXISTS");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      setting: {
        create: {},
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  await recordActivity({
    userId: user.id,
    action: "USER_REGISTERED",
    entityType: "User",
    entityId: user.id,
    status: "SUCCESS",
    details: { email: user.email },
  });

  const token = signAccessToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  return { token, user };
}

export async function loginUser(email: string, password: string): Promise<AuthResponse> {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (!user) {
    throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
  }

  await recordActivity({
    userId: user.id,
    action: "USER_LOGIN",
    entityType: "User",
    entityId: user.id,
    status: "INFO",
    details: { email: user.email },
  });

  const token = signAccessToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    },
  };
}

export async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new AppError("User account not found.", 404, "USER_NOT_FOUND");
  }
  return user;
}
