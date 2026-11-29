import { ForbiddenError, NotFoundError } from "../core/error.response.js";
import * as classRepository from "../repository/class.repository.js";
import * as classMemberRepository from "../repository/classMember.repository.js";
import { checkPermission } from "./permission.service.js";

export const getClassAccess = async (classId, userId) => {
  const foundClass = await classRepository.findById(classId);
  if (!foundClass) {
    throw new NotFoundError("Class not found");
  }

  const [membership, canReadAll] = await Promise.all([
    classMemberRepository.findMembership(classId, userId),
    checkPermission(userId, "CLASS_READ_ALL"),
  ]);

  return {
    class: foundClass,
    isMentor: foundClass.mentorId === userId,
    isMember: Boolean(membership),
    canReadAll,
  };
};

export const ensureCanView = (access) => {
  if (!access.canReadAll && !access.isMentor && !access.isMember) {
    throw new ForbiddenError("You do not have access to this class");
  }
};

export const ensureMentor = (access) => {
  if (!access.isMentor) {
    throw new ForbiddenError(
      "Only the mentor of this class can perform this action",
    );
  }
};

export const ensureMember = (access) => {
  if (!access.isMember) {
    throw new ForbiddenError(
      "Only members of this class can perform this action",
    );
  }
};

const percent = (count, total) =>
  total === 0 ? 0 : Math.round((count / total) * 100);

export const getClassAnalytics = async (classId, userId) => {
  const access = await getClassAccess(classId, userId);

  if (!access.canReadAll && !access.isMentor) {
    throw new ForbiddenError(
      "You do not have access to the analytics for this class",
    );
  }

  const stats = await classRepository.findAnalyticsByClassId(classId);

  return {
    // Tỷ lệ hoàn thành bài học của cả lớp = tổng số lượt đánh dấu hoàn thành (lesson_progress)
    // / (số thành viên hiện tại × số bài). Người đã rời lớp không được tính (xem current_members).
    lessonCompletionRate: percent(
      stats.completedCount,
      stats.memberCount * stats.lessonCount,
    ),
    submissionRate: percent(
      stats.submittedCount,
      stats.memberCount * stats.assignmentCount,
    ),
    averageScore: stats.averageScore,
  };
};
