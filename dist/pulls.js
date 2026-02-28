// operations/pulls.ts
import { z as z2 } from "zod";

// common/utils.ts
import { getUserAgent } from "universal-user-agent";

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

// common/version.ts
var VERSION = "0.6.2";

// common/utils.ts
async function parseResponseBody(response) {
  const contentType = response.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    return response.json();
  }
  return response.text();
}
var USER_AGENT = `modelcontextprotocol/servers/github/v${VERSION} ${getUserAgent()}`;
async function githubRequest(url, options = {}) {
  const headers = {
    "Accept": "application/vnd.github.v3+json",
    "Content-Type": "application/json",
    "User-Agent": USER_AGENT,
    ...options.headers
  };
  if (process.env.GITHUB_PERSONAL_ACCESS_TOKEN) {
    headers["Authorization"] = `Bearer ${process.env.GITHUB_PERSONAL_ACCESS_TOKEN}`;
  }
  const response = await fetch(url, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : void 0
  });
  const responseBody = await parseResponseBody(response);
  if (!response.ok) {
    throw createGitHubError(response.status, responseBody);
  }
  return responseBody;
}

// common/types.ts
import { z } from "zod";
var GitHubAuthorSchema = z.object({
  name: z.string(),
  email: z.string(),
  date: z.string()
});
var GitHubOwnerSchema = z.object({
  login: z.string(),
  id: z.number(),
  node_id: z.string(),
  avatar_url: z.string(),
  url: z.string(),
  html_url: z.string(),
  type: z.string()
});
var GitHubRepositorySchema = z.object({
  id: z.number(),
  node_id: z.string(),
  name: z.string(),
  full_name: z.string(),
  private: z.boolean(),
  owner: GitHubOwnerSchema,
  html_url: z.string(),
  description: z.string().nullable(),
  fork: z.boolean(),
  url: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  pushed_at: z.string(),
  git_url: z.string(),
  ssh_url: z.string(),
  clone_url: z.string(),
  default_branch: z.string()
});
var GithubFileContentLinks = z.object({
  self: z.string(),
  git: z.string().nullable(),
  html: z.string().nullable()
});
var GitHubFileContentSchema = z.object({
  name: z.string(),
  path: z.string(),
  sha: z.string(),
  size: z.number(),
  url: z.string(),
  html_url: z.string(),
  git_url: z.string(),
  download_url: z.string(),
  type: z.string(),
  content: z.string().optional(),
  encoding: z.string().optional(),
  _links: GithubFileContentLinks
});
var GitHubDirectoryContentSchema = z.object({
  type: z.string(),
  size: z.number(),
  name: z.string(),
  path: z.string(),
  sha: z.string(),
  url: z.string(),
  git_url: z.string(),
  html_url: z.string(),
  download_url: z.string().nullable()
});
var GitHubContentSchema = z.union([
  GitHubFileContentSchema,
  z.array(GitHubDirectoryContentSchema)
]);
var GitHubTreeEntrySchema = z.object({
  path: z.string(),
  mode: z.enum(["100644", "100755", "040000", "160000", "120000"]),
  type: z.enum(["blob", "tree", "commit"]),
  size: z.number().optional(),
  sha: z.string(),
  url: z.string()
});
var GitHubTreeSchema = z.object({
  sha: z.string(),
  url: z.string(),
  tree: z.array(GitHubTreeEntrySchema),
  truncated: z.boolean()
});
var GitHubCommitSchema = z.object({
  sha: z.string(),
  node_id: z.string(),
  url: z.string(),
  author: GitHubAuthorSchema,
  committer: GitHubAuthorSchema,
  message: z.string(),
  tree: z.object({
    sha: z.string(),
    url: z.string()
  }),
  parents: z.array(
    z.object({
      sha: z.string(),
      url: z.string()
    })
  )
});
var GitHubListCommitsSchema = z.array(z.object({
  sha: z.string(),
  node_id: z.string(),
  commit: z.object({
    author: GitHubAuthorSchema,
    committer: GitHubAuthorSchema,
    message: z.string(),
    tree: z.object({
      sha: z.string(),
      url: z.string()
    }),
    url: z.string(),
    comment_count: z.number()
  }),
  url: z.string(),
  html_url: z.string(),
  comments_url: z.string()
}));
var GitHubReferenceSchema = z.object({
  ref: z.string(),
  node_id: z.string(),
  url: z.string(),
  object: z.object({
    sha: z.string(),
    type: z.string(),
    url: z.string()
  })
});
var GitHubIssueAssigneeSchema = z.object({
  login: z.string(),
  id: z.number(),
  avatar_url: z.string(),
  url: z.string(),
  html_url: z.string()
});
var GitHubLabelSchema = z.object({
  id: z.number(),
  node_id: z.string(),
  url: z.string(),
  name: z.string(),
  color: z.string(),
  default: z.boolean(),
  description: z.string().optional()
});
var GitHubMilestoneSchema = z.object({
  url: z.string(),
  html_url: z.string(),
  labels_url: z.string(),
  id: z.number(),
  node_id: z.string(),
  number: z.number(),
  title: z.string(),
  description: z.string(),
  state: z.string()
});
var GitHubIssueSchema = z.object({
  url: z.string(),
  repository_url: z.string(),
  labels_url: z.string(),
  comments_url: z.string(),
  events_url: z.string(),
  html_url: z.string(),
  id: z.number(),
  node_id: z.string(),
  number: z.number(),
  title: z.string(),
  user: GitHubIssueAssigneeSchema,
  labels: z.array(GitHubLabelSchema),
  state: z.string(),
  locked: z.boolean(),
  assignee: GitHubIssueAssigneeSchema.nullable(),
  assignees: z.array(GitHubIssueAssigneeSchema),
  milestone: GitHubMilestoneSchema.nullable(),
  comments: z.number(),
  created_at: z.string(),
  updated_at: z.string(),
  closed_at: z.string().nullable(),
  body: z.string().nullable()
});
var GitHubSearchResponseSchema = z.object({
  total_count: z.number(),
  incomplete_results: z.boolean(),
  items: z.array(GitHubRepositorySchema)
});
var GitHubPullRequestRefSchema = z.object({
  label: z.string(),
  ref: z.string(),
  sha: z.string(),
  user: GitHubIssueAssigneeSchema,
  repo: GitHubRepositorySchema
});
var GitHubPullRequestSchema = z.object({
  url: z.string(),
  id: z.number(),
  node_id: z.string(),
  html_url: z.string(),
  diff_url: z.string(),
  patch_url: z.string(),
  issue_url: z.string(),
  number: z.number(),
  state: z.string(),
  locked: z.boolean(),
  title: z.string(),
  user: GitHubIssueAssigneeSchema,
  body: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  closed_at: z.string().nullable(),
  merged_at: z.string().nullable(),
  merge_commit_sha: z.string().nullable(),
  assignee: GitHubIssueAssigneeSchema.nullable(),
  assignees: z.array(GitHubIssueAssigneeSchema),
  requested_reviewers: z.array(GitHubIssueAssigneeSchema),
  labels: z.array(GitHubLabelSchema),
  head: GitHubPullRequestRefSchema,
  base: GitHubPullRequestRefSchema
});

// operations/pulls.ts
var PullRequestFileSchema = z2.object({
  sha: z2.string(),
  filename: z2.string(),
  status: z2.enum(["added", "removed", "modified", "renamed", "copied", "changed", "unchanged"]),
  additions: z2.number(),
  deletions: z2.number(),
  changes: z2.number(),
  blob_url: z2.string(),
  raw_url: z2.string(),
  contents_url: z2.string(),
  patch: z2.string().optional()
});
var StatusCheckSchema = z2.object({
  url: z2.string(),
  state: z2.enum(["error", "failure", "pending", "success"]),
  description: z2.string().nullable(),
  target_url: z2.string().nullable(),
  context: z2.string(),
  created_at: z2.string(),
  updated_at: z2.string()
});
var CombinedStatusSchema = z2.object({
  state: z2.enum(["error", "failure", "pending", "success"]),
  statuses: z2.array(StatusCheckSchema),
  sha: z2.string(),
  total_count: z2.number()
});
var PullRequestCommentSchema = z2.object({
  url: z2.string(),
  id: z2.number(),
  node_id: z2.string(),
  pull_request_review_id: z2.number().nullable(),
  diff_hunk: z2.string(),
  path: z2.string().nullable(),
  position: z2.number().nullable(),
  original_position: z2.number().nullable(),
  commit_id: z2.string(),
  original_commit_id: z2.string(),
  user: GitHubIssueAssigneeSchema,
  body: z2.string(),
  created_at: z2.string(),
  updated_at: z2.string(),
  html_url: z2.string(),
  pull_request_url: z2.string(),
  author_association: z2.string(),
  _links: z2.object({
    self: z2.object({ href: z2.string() }),
    html: z2.object({ href: z2.string() }),
    pull_request: z2.object({ href: z2.string() })
  })
});
var PullRequestReviewSchema = z2.object({
  id: z2.number(),
  node_id: z2.string(),
  user: GitHubIssueAssigneeSchema,
  body: z2.string().nullable(),
  state: z2.enum(["APPROVED", "CHANGES_REQUESTED", "COMMENTED", "DISMISSED", "PENDING"]),
  html_url: z2.string(),
  pull_request_url: z2.string(),
  commit_id: z2.string(),
  submitted_at: z2.string().nullable(),
  author_association: z2.string()
});
var CreatePullRequestSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  title: z2.string().describe("Pull request title"),
  body: z2.string().optional().describe("Pull request body/description"),
  head: z2.string().describe("The name of the branch where your changes are implemented"),
  base: z2.string().describe("The name of the branch you want the changes pulled into"),
  draft: z2.boolean().optional().describe("Whether to create the pull request as a draft"),
  maintainer_can_modify: z2.boolean().optional().describe("Whether maintainers can modify the pull request")
});
var GetPullRequestSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  pull_number: z2.number().describe("Pull request number")
});
var ListPullRequestsSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  state: z2.enum(["open", "closed", "all"]).optional().describe("State of the pull requests to return"),
  head: z2.string().optional().describe("Filter by head user or head organization and branch name"),
  base: z2.string().optional().describe("Filter by base branch name"),
  sort: z2.enum(["created", "updated", "popularity", "long-running"]).optional().describe("What to sort results by"),
  direction: z2.enum(["asc", "desc"]).optional().describe("The direction of the sort"),
  per_page: z2.number().optional().describe("Results per page (max 100)"),
  page: z2.number().optional().describe("Page number of the results")
});
var CreatePullRequestReviewSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  pull_number: z2.number().describe("Pull request number"),
  commit_id: z2.string().optional().describe("The SHA of the commit that needs a review"),
  body: z2.string().describe("The body text of the review"),
  event: z2.enum(["APPROVE", "REQUEST_CHANGES", "COMMENT"]).describe("The review action to perform"),
  comments: z2.array(z2.object({
    path: z2.string().describe("The relative path to the file being commented on"),
    position: z2.number().describe("The position in the diff where you want to add a review comment"),
    body: z2.string().describe("Text of the review comment")
  })).optional().describe("Comments to post as part of the review")
});
var MergePullRequestSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  pull_number: z2.number().describe("Pull request number"),
  commit_title: z2.string().optional().describe("Title for the automatic commit message"),
  commit_message: z2.string().optional().describe("Extra detail to append to automatic commit message"),
  merge_method: z2.enum(["merge", "squash", "rebase"]).optional().describe("Merge method to use")
});
var GetPullRequestFilesSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  pull_number: z2.number().describe("Pull request number")
});
var GetPullRequestStatusSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  pull_number: z2.number().describe("Pull request number")
});
var UpdatePullRequestBranchSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  pull_number: z2.number().describe("Pull request number"),
  expected_head_sha: z2.string().optional().describe("The expected SHA of the pull request's HEAD ref")
});
var GetPullRequestCommentsSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  pull_number: z2.number().describe("Pull request number")
});
var GetPullRequestReviewsSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  pull_number: z2.number().describe("Pull request number")
});
async function createPullRequest(params) {
  const { owner, repo, ...options } = CreatePullRequestSchema.parse(params);
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls`,
    {
      method: "POST",
      body: options
    }
  );
  return GitHubPullRequestSchema.parse(response);
}
async function getPullRequest(owner, repo, pullNumber) {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}`
  );
  return GitHubPullRequestSchema.parse(response);
}
async function listPullRequests(owner, repo, options) {
  const url = new URL(`https://api.github.com/repos/${owner}/${repo}/pulls`);
  if (options.state) url.searchParams.append("state", options.state);
  if (options.head) url.searchParams.append("head", options.head);
  if (options.base) url.searchParams.append("base", options.base);
  if (options.sort) url.searchParams.append("sort", options.sort);
  if (options.direction) url.searchParams.append("direction", options.direction);
  if (options.per_page) url.searchParams.append("per_page", options.per_page.toString());
  if (options.page) url.searchParams.append("page", options.page.toString());
  const response = await githubRequest(url.toString());
  return z2.array(GitHubPullRequestSchema).parse(response);
}
async function createPullRequestReview(owner, repo, pullNumber, options) {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}/reviews`,
    {
      method: "POST",
      body: options
    }
  );
  return PullRequestReviewSchema.parse(response);
}
async function mergePullRequest(owner, repo, pullNumber, options) {
  return githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}/merge`,
    {
      method: "PUT",
      body: options
    }
  );
}
async function getPullRequestFiles(owner, repo, pullNumber) {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}/files`
  );
  return z2.array(PullRequestFileSchema).parse(response);
}
async function updatePullRequestBranch(owner, repo, pullNumber, expectedHeadSha) {
  await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}/update-branch`,
    {
      method: "PUT",
      body: expectedHeadSha ? { expected_head_sha: expectedHeadSha } : void 0
    }
  );
}
async function getPullRequestComments(owner, repo, pullNumber) {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}/comments`
  );
  return z2.array(PullRequestCommentSchema).parse(response);
}
async function getPullRequestReviews(owner, repo, pullNumber) {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}/reviews`
  );
  return z2.array(PullRequestReviewSchema).parse(response);
}
async function getPullRequestStatus(owner, repo, pullNumber) {
  const pr = await getPullRequest(owner, repo, pullNumber);
  const sha = pr.head.sha;
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/commits/${sha}/status`
  );
  return CombinedStatusSchema.parse(response);
}
export {
  CombinedStatusSchema,
  CreatePullRequestReviewSchema,
  CreatePullRequestSchema,
  GetPullRequestCommentsSchema,
  GetPullRequestFilesSchema,
  GetPullRequestReviewsSchema,
  GetPullRequestSchema,
  GetPullRequestStatusSchema,
  ListPullRequestsSchema,
  MergePullRequestSchema,
  PullRequestCommentSchema,
  PullRequestFileSchema,
  PullRequestReviewSchema,
  StatusCheckSchema,
  UpdatePullRequestBranchSchema,
  createPullRequest,
  createPullRequestReview,
  getPullRequest,
  getPullRequestComments,
  getPullRequestFiles,
  getPullRequestReviews,
  getPullRequestStatus,
  listPullRequests,
  mergePullRequest,
  updatePullRequestBranch
};
