import pool from "../config/db.config.js";
import { BadRequestError } from "../core/error.response.js";

const CLASS_COLUMNS = `
  id, name, description,
  start_date AS "startDate",
  end_date AS "endDate",
  mentor_id AS "mentorId"
`;
const CLASS_RECORD_COLUMNS = `
  ${CLASS_COLUMNS},
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

const buildOrderBy = ({ sortBy = "id", order = "ASC" }) => {
  const sortColumns = {
    id: "id",
    name: "name",
    description: "description",
    startDate: "start_date",
    endDate: "end_date",
    mentorId: "mentor_id",
    start_date: "start_date",
    end_date: "end_date",
    mentor_id: "mentor_id",
  };

  if (typeof sortBy !== "string" || !Object.hasOwn(sortColumns, sortBy)) {
    throw new BadRequestError(`Invalid sort column: ${sortBy}`);
  }

  const validOrders = ["asc", "desc"];

  if (!validOrders.includes(String(order).toLowerCase())) {
    throw new BadRequestError(`Invalid sort order: ${order}`);
  }

  const orderBy = `ORDER BY c.${sortColumns[sortBy]} ${order}`;
  return sortBy === "id" ? orderBy : `${orderBy}, c.id ASC`;
};

export const findAll = async (query) => {
  const result = await pool.query(
    `
      SELECT ${CLASS_COLUMNS}
      FROM classes c
      ${buildOrderBy(query)}
    `,
  );

  return result.rows;
};

export const findAllForUser = async (userId, query) => {
  const result = await pool.query(
    `
      SELECT ${CLASS_COLUMNS}
      FROM classes c
      WHERE c.mentor_id = $1
         OR EXISTS (
           SELECT 1 FROM class_members cm
           WHERE cm.class_id = c.id AND cm.member_id = $1
         )
      ${buildOrderBy(query)}
    `,
    [userId],
  );

  return result.rows;
};

export const findById = async (id) => {
  const result = await pool.query(
    `
      SELECT ${CLASS_COLUMNS}
      FROM classes
      WHERE id = $1
    `,
    [id],
  );
  return result.rows[0] || null;
};

export const findByName = async (name) => {
  const result = await pool.query(
    `SELECT ${CLASS_RECORD_COLUMNS} FROM classes WHERE name = $1`,
    [name],
  );
  return result.rows[0] || null;
};

export const create = async ({
  name,
  description,
  startDate,
  endDate,
  mentorId,
}) => {
  const result = await pool.query(
    `
      INSERT INTO classes (name, description, start_date, end_date, mentor_id)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING ${CLASS_RECORD_COLUMNS}
    `,
    [name, description, startDate, endDate, mentorId],
  );
  return result.rows[0];
};

export const update = async (
  id,
  { name, description, startDate, endDate, mentorId },
) => {
  const result = await pool.query(
    `
      UPDATE classes
      SET name = COALESCE($1, name),
          description = COALESCE($2, description),
          start_date = COALESCE($3, start_date),
          end_date = COALESCE($4, end_date),
          mentor_id = COALESCE($5, mentor_id),
          updated_at = NOW()
      WHERE id = $6
      RETURNING ${CLASS_RECORD_COLUMNS}
    `,
    [
      name ?? null,
      description ?? null,
      startDate ?? null,
      endDate ?? null,
      mentorId ?? null,
      id,
    ],
  );
  return result.rows[0];
};

export const deleteById = async (id) => {
  const result = await pool.query(
    `DELETE FROM classes WHERE id = $1 RETURNING ${CLASS_RECORD_COLUMNS}`,
    [id],
  );
  return result.rows[0] || null;
};

export const findAnalyticsByClassId = async (classId) => {
  const { rows } = await pool.query(
    `
    WITH current_members AS (
      SELECT member_id FROM class_members WHERE class_id = $1
    ),
    class_lessons AS (
      SELECT id FROM lessons WHERE class_id = $1
    ),
    class_assignments AS (
      SELECT id FROM assignments WHERE class_id = $1
    ),
    submission_stats AS (
      SELECT
        COUNT(*)::int AS submitted_count,
        ROUND(AVG(s.score), 2) AS average_score
      FROM submissions s
      JOIN class_assignments a ON a.id = s.assignment_id
      JOIN current_members cm ON cm.member_id = s.member_id
    )
    SELECT
      (SELECT COUNT(*)::int FROM current_members) AS "memberCount",
      (SELECT COUNT(*)::int FROM class_lessons) AS "lessonCount",
      (SELECT COUNT(*)::int FROM class_assignments) AS "assignmentCount",
      (
        SELECT COUNT(*)::int
        FROM lesson_progress lp
        JOIN class_lessons l ON l.id = lp.lesson_id
        JOIN current_members cm ON cm.member_id = lp.member_id
      ) AS "completedCount",
      submitted_count AS "submittedCount",
      average_score AS "averageScore"
    FROM submission_stats
    `,
    [classId],
  );

  return rows[0];
};
