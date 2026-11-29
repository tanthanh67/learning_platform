import pool from "../config/db.config.js";

const LESSON_COLUMNS = `
  id, title, content,
  class_id AS "classId",
  lesson_order AS "lessonOrder",
  created_by AS "createdBy",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export const findByClassId = async (classId, userId) => {
  const result = await pool.query(
    `
      SELECT
        l.id, l.title, l.content,
        l.class_id AS "classId",
        l.lesson_order AS "lessonOrder",
        l.created_by AS "createdBy",
        l.created_at AS "createdAt",
        l.updated_at AS "updatedAt",
        -- Thời điểm người đang xem đánh dấu hoàn thành bài này; NULL nếu chưa đánh dấu.
        lp.completed_at AS "completedAt"
      FROM lessons l
      -- LEFT JOIN để vẫn trả về bài chưa học; điều kiện member_id = $2 chỉ lấy tiến độ của chính người gọi.
      LEFT JOIN lesson_progress lp
        ON lp.lesson_id = l.id AND lp.member_id = $2
      WHERE l.class_id = $1
      ORDER BY l.lesson_order
    `,
    [classId, userId],
  );
  return result.rows;
};

export const findById = async (id) => {
  const result = await pool.query(
    `SELECT ${LESSON_COLUMNS} FROM lessons WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

export const findByOrder = async (classId, lessonOrder) => {
  const result = await pool.query(
    `SELECT ${LESSON_COLUMNS} FROM lessons WHERE class_id = $1 AND lesson_order = $2`,
    [classId, lessonOrder],
  );
  return result.rows[0] || null;
};

export const create = async ({
  classId,
  title,
  content,
  lessonOrder,
  createdBy,
}) => {
  const result = await pool.query(
    `
      INSERT INTO lessons (class_id, title, content, lesson_order, created_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING ${LESSON_COLUMNS}
    `,
    [classId, title, content ?? null, lessonOrder, createdBy],
  );
  return result.rows[0];
};

export const update = async (id, { title, content, lessonOrder }) => {
  const result = await pool.query(
    `
      UPDATE lessons
      SET title = COALESCE($1, title),
          content = COALESCE($2, content),
          lesson_order = COALESCE($3, lesson_order),
          updated_at = NOW()
      WHERE id = $4
      RETURNING ${LESSON_COLUMNS}
    `,
    [title ?? null, content ?? null, lessonOrder ?? null, id],
  );
  return result.rows[0] || null;
};

export const deleteById = async (id) => {
  const result = await pool.query(
    `DELETE FROM lessons WHERE id = $1 RETURNING ${LESSON_COLUMNS}`,
    [id],
  );
  return result.rows[0] || null;
};

export const findMetadataByLessonId = async (lessonId) => {
  const { rows } = await pool.query(
    `
      SELECT id,
        original_name AS "originalName",
        mime_type AS "mimeType",
        size_bytes AS "sizeBytes",
        created_at AS "createdAt"
      FROM uploads
      WHERE lesson_id = $1
      ORDER BY id
    `,
    [lessonId],
  );

  return rows;
};
