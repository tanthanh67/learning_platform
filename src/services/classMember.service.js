import * as classMembersRepository from "../repository/classMember.repository.js";
import * as classRepository from "../repository/class.repository.js";
import * as userRepository from "../repository/user.repository.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../core/error.response.js";
import { getClassAccess } from "./classAccess.service.js";

// CLASS_MEMBER_READ is granted to MEMBER so mentors can pass the route check;
// this limits them to the classes they mentor. Students get 403.
export const getClassMembers = async (classId, userId) => {
  const access = await getClassAccess(classId, userId);
  if (!access.canReadAll && !access.isMentor) {
    throw new ForbiddenError(
      "Only the mentor of this class or an admin can view its members",
    );
  }

  return classMembersRepository.findByClassId(classId);
};

export const addClassMember = async (classId, memberId) => {
  const existingClass = await classRepository.findById(classId);
  if (!existingClass) {
    throw new NotFoundError("Class not found");
  }

  if (existingClass.mentorId == memberId) {
    throw new BadRequestError("The mentor cannot be a member of the same class");
  }

  const user = await userRepository.findById(memberId);
  if (!user) {
    throw new NotFoundError("User not found");
  }

  const isMember = await userRepository.hasRole(memberId, "MEMBER");
  if (!isMember) {
    throw new BadRequestError("User must have the MEMBER role");
  }

  const existingMember = await classMembersRepository.findMembership(
    classId,
    memberId,
  );
  if (existingMember) {
    throw new ConflictError("Member already exists in the class");
  }

  const newMember = await classMembersRepository.create(classId, memberId);
  if (!newMember) {
    // Another request may have inserted the same membership after our check.
    throw new ConflictError("Member already exists in the class");
  }

  return newMember;
};

export const removeClassMember = async (classId, memberId) => {
  const existingClass = await classRepository.findById(classId);
  if (!existingClass) {
    throw new NotFoundError("Class not found");
  }

  const removedMember = await classMembersRepository.deleteMembership(
    classId,
    memberId,
  );
  if (!removedMember) {
    throw new NotFoundError("Member not found in this class");
  }

  return removedMember;
};
