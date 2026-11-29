import { body, param } from "express-validator";
import { idParamRules } from "./common.validator.js";

export const userRoleParamRules = [
  ...idParamRules,
  param("roleName")
    .isLength({ min: 1, max: 50 })
    .withMessage("Role name must be between 1 and 50 characters long"),
];

export const createUserRules = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Name is required")
    .isLength({ min: 2, max: 50 })
    .withMessage("Name must be between 2 and 50 characters long"),

  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Email is not valid")
    .normalizeEmail(),

  body("password")
    .notEmpty()
    .trim()
    .isStrongPassword()
    .withMessage("Password is not strong enough"),

  body("age")
    .optional()
    .isInt({ min: 1, max: 120 })
    .withMessage("Age must be an integer between 1 and 120"),
];

export const updateUserRules = [
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage("Name must be between 2 and 50 characters long"),

  body("email")
    .optional()
    .trim()
    .isEmail()
    .withMessage("Email is not valid")
    .normalizeEmail(),

  body("password")
    .optional()
    .trim()
    .isStrongPassword()
    .withMessage("Password is not strong enough"),

  body("age")
    .optional()
    .isInt({ min: 1, max: 120 })
    .withMessage("Age must be an integer between 1 and 120"),
];
