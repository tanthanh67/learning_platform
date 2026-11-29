import pool from "../config/db.config.js";

const UPLOAD_COLUMNS = `
  id,
  lesson_id AS "lessonId",
  r2_key AS "r2Key",
  original_name AS "originalName",
  mime_type AS "mimeType",
  size_bytes AS "sizeBytes",
  uploaded_by AS "uploadedBy",
  created_at AS "createdAt"
`;

export const create = async ({
  key,
  originalName,
  mimeType,
  size,
  uploadedBy,
  lessonId = null,
}) => {
  const { rows } = await pool.query(
    `
      INSERT INTO uploads (
        r2_key, original_name, mime_type, size_bytes, uploaded_by, lesson_id
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING ${UPLOAD_COLUMNS}
    `,
    [key, originalName, mimeType, size, uploadedBy, lessonId],
  );

  return rows[0];
};

export const findById = async (id) => {
  const result = await pool.query(
    `SELECT ${UPLOAD_COLUMNS} FROM uploads WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

export const deleteById = async (id) => {
  await pool.query("DELETE FROM uploads WHERE id = $1", [id]);
};

export const createMany = async (files) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const records = [];

    for (const file of files) {
      const result = await client.query(
        `
            INSERT INTO uploads (r2_key, original_name, mime_type, size_bytes, uploaded_by)
            VALUES ($1, $2, $3, $4, $5) 
            RETURNING ${UPLOAD_COLUMNS}
        `,
        [
          file.key,

          file.originalName,
          file.mimeType,
          file.size,
          file.uploadedBy,
        ],
      );
      records.push(result.rows[0]);
    }

    await client.query("COMMIT");

    return records;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};
