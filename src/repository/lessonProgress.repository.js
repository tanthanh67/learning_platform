import pool from "../config/db.config.js";

const PROGRESS_COLUMNS = `
  id,
  lesson_id AS "lessonId",
  member_id AS "memberId",
  completed_at AS "completedAt"
`;

export const findOne = async (lessonId, memberId) => {
  const result = await pool.query(
    `SELECT ${PROGRESS_COLUMNS} FROM lesson_progress WHERE lesson_id = $1 AND member_id = $2`,
    [lessonId, memberId],
  );
  return result.rows[0] || null;
};

// Mỗi cặp (lesson_id, member_id) chỉ có tối đa một dòng nhờ ràng buộc UNIQUE.
// completed_at lấy giá trị mặc định của DB (thời điểm đánh dấu lần đầu).
// ON CONFLICT DO NOTHING: nếu đã có dòng thì không làm gì và RETURNING rỗng -> hàm trả null,
// service sẽ gọi findOne để lấy bản ghi cũ.
export const create = async (lessonId, memberId) => {
  const result = await pool.query(
    `
      INSERT INTO lesson_progress (lesson_id, member_id)
      VALUES ($1, $2)
      ON CONFLICT (lesson_id, member_id) DO NOTHING
      RETURNING ${PROGRESS_COLUMNS}
    `,
    [lessonId, memberId],
  );
  return result.rows[0] || null;
};

// Đếm trong một query: tổng số bài của lớp và số bài trong lớp đó mà member đã đánh dấu.
// JOIN với lessons để chỉ tính bài thuộc lớp này; xóa bài thì các dòng progress của bài đó bị xóa theo (ON DELETE CASCADE).
export const countByClass = async (classId, memberId) => {
  const result = await pool.query(
    `
      SELECT
        (SELECT COUNT(*) FROM lessons WHERE class_id = $1)::int AS "totalLessons",
        (
          SELECT COUNT(*)
          FROM lesson_progress lp
          JOIN lessons l ON l.id = lp.lesson_id
          WHERE l.class_id = $1 AND lp.member_id = $2
        )::int AS "completedLessons"
    `,
    [classId, memberId],
  );
  return result.rows[0];
};
