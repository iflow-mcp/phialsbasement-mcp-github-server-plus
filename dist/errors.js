// common/errors.ts
var GitHubError = class extends Error {
  constructor(message, status, response) {
    super(message);
    this.status = status;
    this.response = response;
    this.name = "GitHubError";
  }
};
var GitHubValidationError = class extends GitHubError {
  constructor(message, status, response) {
    super(message, status, response);
    this.name = "GitHubValidationError";
  }
};
var GitHubResourceNotFoundError = class extends GitHubError {
  constructor(resource) {
    super(`Resource not found: ${resource}`, 404, { message: `${resource} not found` });
    this.name = "GitHubResourceNotFoundError";
  }
};
var GitHubAuthenticationError = class extends GitHubError {
  constructor(message = "Authentication failed") {
    super(message, 401, { message });
    this.name = "GitHubAuthenticationError";
  }
};
var GitHubPermissionError = class extends GitHubError {
  constructor(message = "Insufficient permissions") {
    super(message, 403, { message });
    this.name = "GitHubPermissionError";
  }
};
var GitHubRateLimitError = class extends GitHubError {
  constructor(message = "Rate limit exceeded", resetAt) {
    super(message, 429, { message, reset_at: resetAt.toISOString() });
    this.resetAt = resetAt;
    this.name = "GitHubRateLimitError";
  }
};
var GitHubConflictError = class extends GitHubError {
  constructor(message) {
    super(message, 409, { message });
    this.name = "GitHubConflictError";
  }
};
function isGitHubError(error) {
  return error instanceof GitHubError;
}
function createGitHubError(status, response) {
  switch (status) {
    case 401:
      return new GitHubAuthenticationError(response?.message);
    case 403:
      return new GitHubPermissionError(response?.message);
    case 404:
      return new GitHubResourceNotFoundError(response?.message || "Resource");
    case 409:
      return new GitHubConflictError(response?.message || "Conflict occurred");
    case 422:
      return new GitHubValidationError(
        response?.message || "Validation failed",
        status,
        response
      );
    case 429:
      return new GitHubRateLimitError(
        response?.message,
        new Date(response?.reset_at || Date.now() + 6e4)
      );
    default:
      return new GitHubError(
        response?.message || "GitHub API error",
        status,
        response
      );
  }
}
export {
  GitHubAuthenticationError,
  GitHubConflictError,
  GitHubError,
  GitHubPermissionError,
  GitHubRateLimitError,
  GitHubResourceNotFoundError,
  GitHubValidationError,
  createGitHubError,
  isGitHubError
};
