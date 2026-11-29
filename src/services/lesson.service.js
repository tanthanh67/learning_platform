import {
  ConflictError,
  NotFoundError,
  BadRequestError,
} from "../core/error.response.js";
import * as lessonRepository from "../repository/lesson.repository.js";
import * as lessonProgressRepository from "../repository/lessonProgress.repository.js";
import * as uploadRepository from "../repository/upload.repository.js";
import * as uploadService from "./upload.service.js";
import {
  ensureCanView,
  ensureMember,
  ensureMentor,
  getClassAccess,
} from "./classAccess.service.js";

const findLessonWithAccess = async (lessonId, userId) => {
  const lesson = await lessonRepository.findById(lessonId);
  if (!lesson) {
    throw new NotFoundError("Lesson not found");
  }

  const access = await getClassAccess(lesson.classId, userId);
  return { lesson, access };
};

const ensureOrderAvailable = async (classId, lessonOrder, currentLessonId) => {
  const sameOrderLesson = await lessonRepository.findByOrder(
    classId,
    lessonOrder,
  );
  if (sameOrderLesson && sameOrderLesson.id !== currentLessonId) {
    throw new ConflictError("Lesson order already exists in this class");
  }
};

export const getLessonsByClass = async (classId, userId) => {
  const access = await getClassAccess(classId, userId);
  ensureCanView(access);

  return lessonRepository.findByClassId(classId, userId);
};

export const createLesson = async (
  classId,
  userId,
  { title, content, order },
) => {
  const access = await getClassAccess(classId, userId);
  ensureMentor(access);

  await ensureOrderAvailable(classId, order);

  return lessonRepository.create({
    classId,
    title,
    content,
    lessonOrder: order,
    createdBy: userId,
  });
};

export const getLessonById = async (lessonId, userId) => {
  const { lesson, access } = await findLessonWithAccess(lessonId, userId);
  ensureCanView(access);

  const attachments = await lessonRepository.findMetadataByLessonId(lesson.id);
  return { ...lesson, attachments };
};

export const getLessonForAttachmentUpload = async (lessonId, userId) => {
  const { lesson, access } = await findLessonWithAccess(lessonId, userId);
  ensureMentor(access);
  return lesson;
};

export const uploadLessonAttachment = async (lessonId, userId, file) => {
  if (!file?.size) {
    throw new BadRequestError("A non-empty file is required");
  }

  const { key } = await uploadService.uploadR2(file, "lessons");

  try {
    const upload = await uploadRepository.create({
      key,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      uploadedBy: userId,
      lessonId,
    });

    return {
      id: upload.id,
      originalName: upload.originalName,
      mimeType: upload.mimeType,
      sizeBytes: upload.sizeBytes,
      createdAt: upload.createdAt,
    };
  } catch (error) {
    try {
      await uploadService.deleteFileFromR2(key);
    } catch (cleanupError) {
      console.error("Failed to clean up lesson attachment", cleanupError);
    }
    throw error;
  }
};

export const getLessonAttachmentUrl = async (
  lessonId,
  attachmentId,
  userId,
) => {
  const { lesson, access } = await findLessonWithAccess(lessonId, userId);
  ensureCanView(access);

  const upload = await uploadRepository.findById(attachmentId);
  if (!upload || upload.lessonId !== lesson.id) {
    throw new NotFoundError("Attachment not found in this lesson");
  }

  return uploadService.createFileDownload(upload);
};

export const updateLesson = async (
  lessonId,
  userId,
  { title, content, order },
) => {
  const { lesson, access } = await findLessonWithAccess(lessonId, userId);
  ensureMentor(access);

  if (order !== undefined && order !== lesson.lessonOrder) {
    await ensureOrderAvailable(lesson.classId, order, lesson.id);
  }

  return lessonRepository.update(lesson.id, {
    title,
    content,
    lessonOrder: order,
  });
};

export const deleteLesson = async (lessonId, userId) => {
  const { lesson, access } = await findLessonWithAccess(lessonId, userId);
  ensureMentor(access);

  return lessonRepository.deleteById(lesson.id);
};

/**
 * Đánh dấu "đã học xong" một bài học cho người đang đăng nhập.
 *
 * Tác dụng: ghi một dòng vào bảng lesson_progress (lesson_id, member_id, completed_at).
 * Dòng này là nguồn dữ liệu duy nhất cho tiến độ học, được dùng ở 3 nơi:
 *   1. GET /classes/:id/lessons    -> mỗi bài có completedAt (null = chưa học) để UI hiện dấu tick.
 *   2. GET /classes/:id/progress   -> % hoàn thành của chính học viên (getClassProgress bên dưới).
 *   3. GET /classes/:id/analytics  -> lessonCompletionRate của cả lớp cho mentor/admin.
 *
 * Chỉ thành viên lớp mới được đánh dấu (mentor không tính là học viên nên bị chặn ở ensureMember).
 * Hiện chưa có API bỏ đánh dấu: đã hoàn thành thì giữ nguyên.
 */
export const completeLesson = async (lessonId, userId) => {
  // Tìm bài học + quyền của user trong lớp chứa bài đó (404 nếu bài không tồn tại).
  const { lesson, access } = await findLessonWithAccess(lessonId, userId);
  ensureMember(access);

  // INSERT ... ON CONFLICT DO NOTHING: lần đầu trả về dòng mới tạo,
  // các lần gọi lại trả về null (không tạo bản ghi trùng, không đổi completed_at).
  const progress = await lessonProgressRepository.create(lesson.id, userId);
  // Nếu đã đánh dấu từ trước thì đọc lại bản ghi cũ -> API idempotent, gọi nhiều lần vẫn cùng kết quả.
  return progress ?? lessonProgressRepository.findOne(lesson.id, userId);
};

/**
 * Tiến độ học của chính người đang đăng nhập trong một lớp.
 * progress = số bài đã đánh dấu hoàn thành / tổng số bài của lớp, làm tròn thành %.
 */
export const getClassProgress = async (classId, userId) => {
  const access = await getClassAccess(classId, userId);
  ensureMember(access);

  const { totalLessons, completedLessons } =
    await lessonProgressRepository.countByClass(classId, userId);

  // Lớp chưa có bài nào thì trả 0% thay vì chia cho 0.
  const progress =
    totalLessons === 0
      ? 0
      : Math.round((completedLessons / totalLessons) * 100);

  return { totalLessons, completedLessons, progress };
};
