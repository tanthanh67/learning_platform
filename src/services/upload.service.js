import {
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
} from "../core/error.response.js";
import path from "path";
import { randomUUID } from "crypto";
import { config } from "../config/env.config.js";
import { r2Client } from "../config/r2.config.js";
import * as uploadRepository from "../repository/upload.repository.js";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const MIME_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    ".docx",
  "text/plain": ".txt",
};

const PRESIGNED_URL_TTL = 5 * 60;

export const getPresignedUrl = async (key) => {
  const command = new GetObjectCommand({
    Bucket: config.r2.bucketName,
    Key: key,
  });

  return getSignedUrl(r2Client, command, { expiresIn: PRESIGNED_URL_TTL });
};

export const createFileDownload = async (upload) => ({
  id: upload.id,
  originalName: upload.originalName,
  mimeType: upload.mimeType,
  url: await getPresignedUrl(upload.r2Key),
  expiresIn: PRESIGNED_URL_TTL,
});

const findOwnedStandaloneUpload = async (uploadId, userId) => {
  const upload = await uploadRepository.findById(uploadId);

  if (!upload) {
    throw new NotFoundError("File not found");
  }

  if (upload.lessonId !== null || upload.uploadedBy !== userId) {
    throw new ForbiddenError("You do not have access to this file");
  }

  return upload;
};

export const getFileUrl = async (uploadId, userId) => {
  const upload = await findOwnedStandaloneUpload(uploadId, userId);
  return createFileDownload(upload);
};

export const uploadR2 = async (file, folder = "image") => {
  if (!file || !file.buffer) {
    throw new BadRequestError("No file was provided for upload");
  }

  let extension = path.extname(file.originalname).toLowerCase();

  if (!extension) {
    const mimeType = file.mimetype;
    extension = MIME_EXTENSIONS[mimeType] || ".unknown";
  }

  const filename = `${randomUUID()}${extension}`;

  const key = `${folder}/${filename}`;

  const command = new PutObjectCommand({
    Bucket: config.r2.bucketName,
    Key: key,
    Body: file.buffer,
    ContentType: file.mimetype,
  });

  await r2Client.send(command);

  return { key };
};

export const deleteFileFromR2 = async (key) => {
  if (!key) {
    return;
  }

  const command = new DeleteObjectCommand({
    Bucket: config.r2.bucketName,
    Key: key,
  });

  await r2Client.send(command);
};

export const deleteUpload = async (uploadId, userId) => {
  const upload = await findOwnedStandaloneUpload(uploadId, userId);
  await deleteFileFromR2(upload.r2Key);
  await uploadRepository.deleteById(upload.id);
};

export const uploadImage = async (file, userId) => {
  const { key } = await uploadR2(file, "image");

  try {
    const record = await uploadRepository.create({
      key,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      uploadedBy: userId,
    });

    return record;
  } catch (err) {
    try {
      await deleteFileFromR2(key);
    } catch (error) {
      console.error("Failed to clean up the R2 object:", key, error);
    }
    throw err;
  }
};

export const uploadDocuments = async (files, userId) => {
  if (!files || files.length === 0) {
    throw new BadRequestError("No files were provided for upload");
  }

  const uploaded = [];

  try {
    for (const file of files) {
      const { key } = await uploadR2(file, "documents");

      uploaded.push({
        key,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        uploadedBy: userId,
      });
    }

    return await uploadRepository.createMany(uploaded);
  } catch (err) {
    for (const file of uploaded) {
      try {
        await deleteFileFromR2(file.key);
      } catch (cleanupError) {
        console.error(
          "Failed to clean up the R2 object: ",
          file.key,
          cleanupError,
        );
      }
    }
    throw err;
  }
};
