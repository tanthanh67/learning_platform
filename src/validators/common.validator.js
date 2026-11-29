import { param } from "express-validator";

export const idParamRules = [
  param("id")
    .trim()
    .notEmpty()
    .withMessage("ID is required")
    .isInt({ min: 1, max: 2147483647 })
    .withMessage("ID must be an integer between 1 and 2147483647")
    .bail()
    .toInt(),
];
