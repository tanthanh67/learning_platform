import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../core/error.response.js";
import * as classRepository from "../repository/class.repository.js";
import * as userRepository from "../repository/user.repository.js";
import * as classMemberRepository from "../repository/classMember.repository.js";
import { checkPermission } from "./permission.service.js";
import { ensureCanView, getClassAccess } from "./classAccess.service.js";

export const getAllClasses = async (query, userId) => {
  const canReadAll = await checkPermission(userId, "CLASS_READ_ALL");
  if (canReadAll) {
    return classRepository.findAll(query);
  }

  return classRepository.findAllForUser(userId, query);
};

export const getClassById = async (classId, userId) => {
  const access = await getClassAccess(Number(classId), userId);
  ensureCanView(access);

  return access.class;
};

export const createClass = async (classData) => {
  const existingClass = await classRepository.findByName(classData.name);
  if (existingClass) {
    throw new ConflictError("A class with this name already exists");
  }

  await ensureMentorValid(classData.mentorId);

  return await classRepository.create(classData);
};

export const updateClass = async (classId, updatedData) => {
  const id = Number(classId);
  const existingClass = await classRepository.findById(id);

  if (!existingClass) {
    throw new NotFoundError("Class not found");
  }

  if (updatedData.name && updatedData.name !== existingClass.name) {
    const sameNameClass = await classRepository.findByName(updatedData.name);
    if (sameNameClass && sameNameClass.id !== id) {
      throw new ConflictError("A class with this name already exists");
    }
  }

  const finalStartDate = updatedData.startDate ?? existingClass.startDate;
  const finalEndDate = updatedData.endDate ?? existingClass.endDate;
  if (finalStartDate && finalEndDate && finalEndDate < finalStartDate) {
    throw new BadRequestError("The end date cannot be before the start date");
  }

  await ensureMentorValid(updatedData.mentorId, id);

  return await classRepository.update(id, updatedData);
};

export const deleteClass = async (classId) => {
  const id = Number(classId);
  const existingClass = await classRepository.findById(id);

  if (!existingClass) {
    throw new NotFoundError("Class not found");
  }

  return await classRepository.deleteById(id);
};

const ensureMentorValid = async (mentorId, classId) => {
  if (mentorId === undefined || mentorId === null) {
    return;
  }

  const mentor = await userRepository.findById(mentorId);
  if (!mentor) {
    throw new NotFoundError("Mentor not found");
  }

  if (classId) {
    const membership = await classMemberRepository.findMembership(
      classId,
      mentorId,
    );
    if (membership) {
      throw new BadRequestError("A member of this class cannot be assigned as its mentor");
    }
  }
};
