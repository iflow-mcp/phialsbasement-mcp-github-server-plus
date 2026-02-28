#!/usr/bin/env node

// index.ts
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema
} from "@modelcontextprotocol/sdk/types.js";
import { z as z9 } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

// operations/repository.ts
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
function buildUrl(baseUrl, params) {
  const url = new URL(baseUrl);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== void 0) {
      url.searchParams.append(key, value.toString());
    }
  });
  return url.toString();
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

// operations/repository.ts
var CreateRepositoryOptionsSchema = z2.object({
  name: z2.string().describe("Repository name"),
  description: z2.string().optional().describe("Repository description"),
  private: z2.boolean().optional().describe("Whether the repository should be private"),
  autoInit: z2.boolean().optional().describe("Initialize with README.md")
});
var SearchRepositoriesSchema = z2.object({
  query: z2.string().describe("Search query (see GitHub search syntax)"),
  page: z2.number().optional().describe("Page number for pagination (default: 1)"),
  perPage: z2.number().optional().describe("Number of results per page (default: 30, max: 100)")
});
var ForkRepositorySchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  organization: z2.string().optional().describe("Optional: organization to fork to (defaults to your personal account)")
});
async function createRepository(options) {
  const response = await githubRequest("https://api.github.com/user/repos", {
    method: "POST",
    body: options
  });
  return GitHubRepositorySchema.parse(response);
}
async function searchRepositories(query, page = 1, perPage = 30) {
  const url = new URL("https://api.github.com/search/repositories");
  url.searchParams.append("q", query);
  url.searchParams.append("page", page.toString());
  url.searchParams.append("per_page", perPage.toString());
  const response = await githubRequest(url.toString());
  return GitHubSearchResponseSchema.parse(response);
}
async function forkRepository(owner, repo, organization) {
  const url = organization ? `https://api.github.com/repos/${owner}/${repo}/forks?organization=${organization}` : `https://api.github.com/repos/${owner}/${repo}/forks`;
  const response = await githubRequest(url, { method: "POST" });
  return GitHubRepositorySchema.extend({
    parent: GitHubRepositorySchema,
    source: GitHubRepositorySchema
  }).parse(response);
}

// operations/files.ts
import { z as z3 } from "zod";
import { promises as fs } from "fs";
var FileContentSchema = z3.object({
  path: z3.string(),
  content: z3.string()
});
var FilePathSchema = z3.object({
  path: z3.string(),
  filepath: z3.string()
});
var CreateOrUpdateFileSchema = z3.object({
  owner: z3.string().describe("Repository owner (username or organization)"),
  repo: z3.string().describe("Repository name"),
  path: z3.string().describe("Path where to create/update the file"),
  content: z3.string().describe("Content of the file"),
  message: z3.string().describe("Commit message"),
  branch: z3.string().describe("Branch to create/update the file in"),
  sha: z3.string().optional().describe("SHA of the file being replaced (required when updating existing files)")
});
var GetFileContentsSchema = z3.object({
  owner: z3.string().describe("Repository owner (username or organization)"),
  repo: z3.string().describe("Repository name"),
  path: z3.string().describe("Path to the file or directory"),
  branch: z3.string().optional().describe("Branch to get contents from")
});
var PushFilesContentSchema = z3.object({
  owner: z3.string().describe("Repository owner (username or organization)"),
  repo: z3.string().describe("Repository name"),
  branch: z3.string().describe("Branch to push to (e.g., 'main' or 'master')"),
  files: z3.array(FileContentSchema).describe("Array of files to push with their content"),
  message: z3.string().describe("Commit message")
});
var PushFilesFromPathSchema = z3.object({
  owner: z3.string().describe("Repository owner (username or organization)"),
  repo: z3.string().describe("Repository name"),
  branch: z3.string().describe("Branch to push to (e.g., 'main' or 'master')"),
  files: z3.array(FilePathSchema).describe("Array of files to push from filesystem paths"),
  message: z3.string().describe("Commit message")
});
var GitHubCreateUpdateFileResponseSchema = z3.object({
  content: GitHubFileContentSchema.nullable(),
  commit: z3.object({
    sha: z3.string(),
    node_id: z3.string(),
    url: z3.string(),
    html_url: z3.string(),
    author: GitHubAuthorSchema,
    committer: GitHubAuthorSchema,
    message: z3.string(),
    tree: z3.object({
      sha: z3.string(),
      url: z3.string()
    }),
    parents: z3.array(
      z3.object({
        sha: z3.string(),
        url: z3.string(),
        html_url: z3.string()
      })
    )
  })
});
async function getFileContents(owner, repo, path, branch) {
  let url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  if (branch) {
    url += `?ref=${branch}`;
  }
  const response = await githubRequest(url);
  const data = GitHubContentSchema.parse(response);
  if (!Array.isArray(data) && data.content) {
    data.content = Buffer.from(data.content, "base64").toString("utf8");
  }
  return data;
}
async function createOrUpdateFile(owner, repo, path, content, message, branch, sha) {
  const encodedContent = Buffer.from(content).toString("base64");
  let currentSha = sha;
  if (!currentSha) {
    try {
      const existingFile = await getFileContents(owner, repo, path, branch);
      if (!Array.isArray(existingFile)) {
        currentSha = existingFile.sha;
      }
    } catch (error) {
      console.error("Note: File does not exist in branch, will create new file");
    }
  }
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  const body = {
    message,
    content: encodedContent,
    branch,
    ...currentSha ? { sha: currentSha } : {}
  };
  const response = await githubRequest(url, {
    method: "PUT",
    body
  });
  return GitHubCreateUpdateFileResponseSchema.parse(response);
}
async function createTree(owner, repo, files, baseTree) {
  const tree = files.map((file) => ({
    path: file.path,
    mode: "100644",
    type: "blob",
    content: file.content
  }));
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/git/trees`,
    {
      method: "POST",
      body: {
        tree,
        base_tree: baseTree
      }
    }
  );
  return GitHubTreeSchema.parse(response);
}
async function createCommit(owner, repo, message, tree, parents) {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/git/commits`,
    {
      method: "POST",
      body: {
        message,
        tree,
        parents
      }
    }
  );
  return GitHubCommitSchema.parse(response);
}
async function updateReference(owner, repo, ref, sha) {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/git/refs/${ref}`,
    {
      method: "PATCH",
      body: {
        sha,
        force: true
      }
    }
  );
  return GitHubReferenceSchema.parse(response);
}
async function pushFilesContent(owner, repo, branch, files, message) {
  const refResponse = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/git/refs/heads/${branch}`
  );
  const ref = GitHubReferenceSchema.parse(refResponse);
  const commitSha = ref.object.sha;
  const tree = await createTree(owner, repo, files, commitSha);
  const commit = await createCommit(owner, repo, message, tree.sha, [commitSha]);
  return await updateReference(owner, repo, `heads/${branch}`, commit.sha);
}
async function pushFilesFromPath(owner, repo, branch, files, message) {
  try {
    await Promise.all(
      files.map(async (file) => {
        try {
          await fs.access(file.filepath);
        } catch (err) {
          const error = err;
          throw new Error(`File not accessible: ${file.filepath} - ${error.toString()}`);
        }
      })
    );
    const fileContents = await Promise.all(
      files.map(async (file) => {
        try {
          const content = await fs.readFile(file.filepath, "utf8");
          return {
            path: file.path,
            content
          };
        } catch (err) {
          const error = err;
          throw new Error(`Failed to read file ${file.filepath}: ${error.toString()}`);
        }
      })
    );
    if (!fileContents.length) {
      throw new Error("No files were successfully read");
    }
    return pushFilesContent(owner, repo, branch, fileContents, message);
  } catch (err) {
    const error = err;
    throw new Error(`Failed to push files: ${error.toString()}`);
  }
}

// operations/issues.ts
import { z as z4 } from "zod";
var GetIssueSchema = z4.object({
  owner: z4.string(),
  repo: z4.string(),
  issue_number: z4.number()
});
var IssueCommentSchema = z4.object({
  owner: z4.string(),
  repo: z4.string(),
  issue_number: z4.number(),
  body: z4.string()
});
var CreateIssueOptionsSchema = z4.object({
  title: z4.string(),
  body: z4.string().optional(),
  assignees: z4.array(z4.string()).optional(),
  milestone: z4.number().optional(),
  labels: z4.array(z4.string()).optional()
});
var CreateIssueSchema = z4.object({
  owner: z4.string(),
  repo: z4.string(),
  ...CreateIssueOptionsSchema.shape
});
var ListIssuesOptionsSchema = z4.object({
  owner: z4.string(),
  repo: z4.string(),
  direction: z4.enum(["asc", "desc"]).optional(),
  labels: z4.array(z4.string()).optional(),
  page: z4.number().optional(),
  per_page: z4.number().optional(),
  since: z4.string().optional(),
  sort: z4.enum(["created", "updated", "comments"]).optional(),
  state: z4.enum(["open", "closed", "all"]).optional()
});
var UpdateIssueOptionsSchema = z4.object({
  owner: z4.string(),
  repo: z4.string(),
  issue_number: z4.number(),
  title: z4.string().optional(),
  body: z4.string().optional(),
  assignees: z4.array(z4.string()).optional(),
  milestone: z4.number().optional(),
  labels: z4.array(z4.string()).optional(),
  state: z4.enum(["open", "closed"]).optional()
});
async function getIssue(owner, repo, issue_number) {
  return githubRequest(`https://api.github.com/repos/${owner}/${repo}/issues/${issue_number}`);
}
async function addIssueComment(owner, repo, issue_number, body) {
  return githubRequest(`https://api.github.com/repos/${owner}/${repo}/issues/${issue_number}/comments`, {
    method: "POST",
    body: { body }
  });
}
async function createIssue(owner, repo, options) {
  return githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/issues`,
    {
      method: "POST",
      body: options
    }
  );
}
async function listIssues(owner, repo, options) {
  const urlParams = {
    direction: options.direction,
    labels: options.labels?.join(","),
    page: options.page?.toString(),
    per_page: options.per_page?.toString(),
    since: options.since,
    sort: options.sort,
    state: options.state
  };
  return githubRequest(
    buildUrl(`https://api.github.com/repos/${owner}/${repo}/issues`, urlParams)
  );
}
async function updateIssue(owner, repo, issue_number, options) {
  return githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/issues/${issue_number}`,
    {
      method: "PATCH",
      body: options
    }
  );
}

// operations/pulls.ts
import { z as z5 } from "zod";
var PullRequestFileSchema = z5.object({
  sha: z5.string(),
  filename: z5.string(),
  status: z5.enum(["added", "removed", "modified", "renamed", "copied", "changed", "unchanged"]),
  additions: z5.number(),
  deletions: z5.number(),
  changes: z5.number(),
  blob_url: z5.string(),
  raw_url: z5.string(),
  contents_url: z5.string(),
  patch: z5.string().optional()
});
var StatusCheckSchema = z5.object({
  url: z5.string(),
  state: z5.enum(["error", "failure", "pending", "success"]),
  description: z5.string().nullable(),
  target_url: z5.string().nullable(),
  context: z5.string(),
  created_at: z5.string(),
  updated_at: z5.string()
});
var CombinedStatusSchema = z5.object({
  state: z5.enum(["error", "failure", "pending", "success"]),
  statuses: z5.array(StatusCheckSchema),
  sha: z5.string(),
  total_count: z5.number()
});
var PullRequestCommentSchema = z5.object({
  url: z5.string(),
  id: z5.number(),
  node_id: z5.string(),
  pull_request_review_id: z5.number().nullable(),
  diff_hunk: z5.string(),
  path: z5.string().nullable(),
  position: z5.number().nullable(),
  original_position: z5.number().nullable(),
  commit_id: z5.string(),
  original_commit_id: z5.string(),
  user: GitHubIssueAssigneeSchema,
  body: z5.string(),
  created_at: z5.string(),
  updated_at: z5.string(),
  html_url: z5.string(),
  pull_request_url: z5.string(),
  author_association: z5.string(),
  _links: z5.object({
    self: z5.object({ href: z5.string() }),
    html: z5.object({ href: z5.string() }),
    pull_request: z5.object({ href: z5.string() })
  })
});
var PullRequestReviewSchema = z5.object({
  id: z5.number(),
  node_id: z5.string(),
  user: GitHubIssueAssigneeSchema,
  body: z5.string().nullable(),
  state: z5.enum(["APPROVED", "CHANGES_REQUESTED", "COMMENTED", "DISMISSED", "PENDING"]),
  html_url: z5.string(),
  pull_request_url: z5.string(),
  commit_id: z5.string(),
  submitted_at: z5.string().nullable(),
  author_association: z5.string()
});
var CreatePullRequestSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  title: z5.string().describe("Pull request title"),
  body: z5.string().optional().describe("Pull request body/description"),
  head: z5.string().describe("The name of the branch where your changes are implemented"),
  base: z5.string().describe("The name of the branch you want the changes pulled into"),
  draft: z5.boolean().optional().describe("Whether to create the pull request as a draft"),
  maintainer_can_modify: z5.boolean().optional().describe("Whether maintainers can modify the pull request")
});
var GetPullRequestSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  pull_number: z5.number().describe("Pull request number")
});
var ListPullRequestsSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  state: z5.enum(["open", "closed", "all"]).optional().describe("State of the pull requests to return"),
  head: z5.string().optional().describe("Filter by head user or head organization and branch name"),
  base: z5.string().optional().describe("Filter by base branch name"),
  sort: z5.enum(["created", "updated", "popularity", "long-running"]).optional().describe("What to sort results by"),
  direction: z5.enum(["asc", "desc"]).optional().describe("The direction of the sort"),
  per_page: z5.number().optional().describe("Results per page (max 100)"),
  page: z5.number().optional().describe("Page number of the results")
});
var CreatePullRequestReviewSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  pull_number: z5.number().describe("Pull request number"),
  commit_id: z5.string().optional().describe("The SHA of the commit that needs a review"),
  body: z5.string().describe("The body text of the review"),
  event: z5.enum(["APPROVE", "REQUEST_CHANGES", "COMMENT"]).describe("The review action to perform"),
  comments: z5.array(z5.object({
    path: z5.string().describe("The relative path to the file being commented on"),
    position: z5.number().describe("The position in the diff where you want to add a review comment"),
    body: z5.string().describe("Text of the review comment")
  })).optional().describe("Comments to post as part of the review")
});
var MergePullRequestSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  pull_number: z5.number().describe("Pull request number"),
  commit_title: z5.string().optional().describe("Title for the automatic commit message"),
  commit_message: z5.string().optional().describe("Extra detail to append to automatic commit message"),
  merge_method: z5.enum(["merge", "squash", "rebase"]).optional().describe("Merge method to use")
});
var GetPullRequestFilesSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  pull_number: z5.number().describe("Pull request number")
});
var GetPullRequestStatusSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  pull_number: z5.number().describe("Pull request number")
});
var UpdatePullRequestBranchSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  pull_number: z5.number().describe("Pull request number"),
  expected_head_sha: z5.string().optional().describe("The expected SHA of the pull request's HEAD ref")
});
var GetPullRequestCommentsSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  pull_number: z5.number().describe("Pull request number")
});
var GetPullRequestReviewsSchema = z5.object({
  owner: z5.string().describe("Repository owner (username or organization)"),
  repo: z5.string().describe("Repository name"),
  pull_number: z5.number().describe("Pull request number")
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

// operations/branches.ts
import { z as z6 } from "zod";
var CreateBranchOptionsSchema = z6.object({
  ref: z6.string(),
  sha: z6.string()
});
var CreateBranchSchema = z6.object({
  owner: z6.string().describe("Repository owner (username or organization)"),
  repo: z6.string().describe("Repository name"),
  branch: z6.string().describe("Name for the new branch"),
  from_branch: z6.string().optional().describe("Optional: source branch to create from (defaults to the repository's default branch)")
});
async function getDefaultBranchSHA(owner, repo) {
  try {
    const response = await githubRequest(
      `https://api.github.com/repos/${owner}/${repo}/git/refs/heads/main`
    );
    const data = GitHubReferenceSchema.parse(response);
    return data.object.sha;
  } catch (error) {
    const masterResponse = await githubRequest(
      `https://api.github.com/repos/${owner}/${repo}/git/refs/heads/master`
    );
    if (!masterResponse) {
      throw new Error("Could not find default branch (tried 'main' and 'master')");
    }
    const data = GitHubReferenceSchema.parse(masterResponse);
    return data.object.sha;
  }
}
async function createBranch(owner, repo, options) {
  const fullRef = `refs/heads/${options.ref}`;
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/git/refs`,
    {
      method: "POST",
      body: {
        ref: fullRef,
        sha: options.sha
      }
    }
  );
  return GitHubReferenceSchema.parse(response);
}
async function getBranchSHA(owner, repo, branch) {
  const response = await githubRequest(
    `https://api.github.com/repos/${owner}/${repo}/git/refs/heads/${branch}`
  );
  const data = GitHubReferenceSchema.parse(response);
  return data.object.sha;
}
async function createBranchFromRef(owner, repo, newBranch, fromBranch) {
  let sha;
  if (fromBranch) {
    sha = await getBranchSHA(owner, repo, fromBranch);
  } else {
    sha = await getDefaultBranchSHA(owner, repo);
  }
  return createBranch(owner, repo, {
    ref: newBranch,
    sha
  });
}

// operations/search.ts
import { z as z7 } from "zod";
var SearchOptions = z7.object({
  q: z7.string(),
  order: z7.enum(["asc", "desc"]).optional(),
  page: z7.number().min(1).optional(),
  per_page: z7.number().min(1).max(100).optional()
});
var SearchUsersOptions = SearchOptions.extend({
  sort: z7.enum(["followers", "repositories", "joined"]).optional()
});
var SearchIssuesOptions = SearchOptions.extend({
  sort: z7.enum([
    "comments",
    "reactions",
    "reactions-+1",
    "reactions--1",
    "reactions-smile",
    "reactions-thinking_face",
    "reactions-heart",
    "reactions-tada",
    "interactions",
    "created",
    "updated"
  ]).optional()
});
var SearchCodeSchema = SearchOptions;
var SearchUsersSchema = SearchUsersOptions;
var SearchIssuesSchema = SearchIssuesOptions;
async function searchCode(params) {
  return githubRequest(buildUrl("https://api.github.com/search/code", params));
}
async function searchIssues(params) {
  return githubRequest(buildUrl("https://api.github.com/search/issues", params));
}
async function searchUsers(params) {
  return githubRequest(buildUrl("https://api.github.com/search/users", params));
}

// operations/commits.ts
import { z as z8 } from "zod";
var ListCommitsSchema = z8.object({
  owner: z8.string(),
  repo: z8.string(),
  sha: z8.string().optional(),
  page: z8.number().optional(),
  perPage: z8.number().optional()
});
async function listCommits(owner, repo, page, perPage, sha) {
  return githubRequest(
    buildUrl(`https://api.github.com/repos/${owner}/${repo}/commits`, {
      page: page?.toString(),
      per_page: perPage?.toString(),
      sha
    })
  );
}

// index.ts
var server = new Server(
  {
    name: "github-mcp-server",
    version: VERSION
  },
  {
    capabilities: {
      tools: {}
    }
  }
);
function formatGitHubError(error) {
  let message = `GitHub API Error: ${error.message}`;
  if (error instanceof GitHubValidationError) {
    message = `Validation Error: ${error.message}`;
    if (error.response) {
      message += `
Details: ${JSON.stringify(error.response)}`;
    }
  } else if (error instanceof GitHubResourceNotFoundError) {
    message = `Not Found: ${error.message}`;
  } else if (error instanceof GitHubAuthenticationError) {
    message = `Authentication Failed: ${error.message}`;
  } else if (error instanceof GitHubPermissionError) {
    message = `Permission Denied: ${error.message}`;
  } else if (error instanceof GitHubRateLimitError) {
    message = `Rate Limit Exceeded: ${error.message}
Resets at: ${error.resetAt.toISOString()}`;
  } else if (error instanceof GitHubConflictError) {
    message = `Conflict: ${error.message}`;
  }
  return message;
}
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "create_or_update_file",
        description: "Create or update a single file in a GitHub repository",
        inputSchema: zodToJsonSchema(CreateOrUpdateFileSchema)
      },
      {
        name: "search_repositories",
        description: "Search for GitHub repositories",
        inputSchema: zodToJsonSchema(SearchRepositoriesSchema)
      },
      {
        name: "create_repository",
        description: "Create a new GitHub repository in your account",
        inputSchema: zodToJsonSchema(CreateRepositoryOptionsSchema)
      },
      {
        name: "get_file_contents",
        description: "Get the contents of a file or directory from a GitHub repository",
        inputSchema: zodToJsonSchema(GetFileContentsSchema)
      },
      {
        name: "push_files_content",
        description: "Push multiple files with direct content to a GitHub repository in a single commit",
        inputSchema: zodToJsonSchema(PushFilesContentSchema)
      },
      {
        name: "push_files_from_path",
        description: "Push multiple files from filesystem paths to a GitHub repository in a single commit",
        inputSchema: zodToJsonSchema(PushFilesFromPathSchema)
      },
      {
        name: "create_issue",
        description: "Create a new issue in a GitHub repository",
        inputSchema: zodToJsonSchema(CreateIssueSchema)
      },
      {
        name: "create_pull_request",
        description: "Create a new pull request in a GitHub repository",
        inputSchema: zodToJsonSchema(CreatePullRequestSchema)
      },
      {
        name: "fork_repository",
        description: "Fork a GitHub repository to your account or specified organization",
        inputSchema: zodToJsonSchema(ForkRepositorySchema)
      },
      {
        name: "create_branch",
        description: "Create a new branch in a GitHub repository",
        inputSchema: zodToJsonSchema(CreateBranchSchema)
      },
      {
        name: "list_commits",
        description: "Get list of commits of a branch in a GitHub repository",
        inputSchema: zodToJsonSchema(ListCommitsSchema)
      },
      {
        name: "list_issues",
        description: "List issues in a GitHub repository with filtering options",
        inputSchema: zodToJsonSchema(ListIssuesOptionsSchema)
      },
      {
        name: "update_issue",
        description: "Update an existing issue in a GitHub repository",
        inputSchema: zodToJsonSchema(UpdateIssueOptionsSchema)
      },
      {
        name: "add_issue_comment",
        description: "Add a comment to an existing issue",
        inputSchema: zodToJsonSchema(IssueCommentSchema)
      },
      {
        name: "search_code",
        description: "Search for code across GitHub repositories",
        inputSchema: zodToJsonSchema(SearchCodeSchema)
      },
      {
        name: "search_issues",
        description: "Search for issues and pull requests across GitHub repositories",
        inputSchema: zodToJsonSchema(SearchIssuesSchema)
      },
      {
        name: "search_users",
        description: "Search for users on GitHub",
        inputSchema: zodToJsonSchema(SearchUsersSchema)
      },
      {
        name: "get_issue",
        description: "Get details of a specific issue in a GitHub repository.",
        inputSchema: zodToJsonSchema(GetIssueSchema)
      }
    ]
  };
});
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    if (!request.params.arguments) {
      throw new Error("Arguments are required");
    }
    switch (request.params.name) {
      case "fork_repository": {
        const args = ForkRepositorySchema.parse(request.params.arguments);
        const fork = await forkRepository(args.owner, args.repo, args.organization);
        return {
          content: [{ type: "text", text: JSON.stringify(fork, null, 2) }]
        };
      }
      case "create_branch": {
        const args = CreateBranchSchema.parse(request.params.arguments);
        const branch = await createBranchFromRef(
          args.owner,
          args.repo,
          args.branch,
          args.from_branch
        );
        return {
          content: [{ type: "text", text: JSON.stringify(branch, null, 2) }]
        };
      }
      case "search_repositories": {
        const args = SearchRepositoriesSchema.parse(request.params.arguments);
        const results = await searchRepositories(
          args.query,
          args.page,
          args.perPage
        );
        return {
          content: [{ type: "text", text: JSON.stringify(results, null, 2) }]
        };
      }
      case "create_repository": {
        const args = CreateRepositoryOptionsSchema.parse(request.params.arguments);
        const result = await createRepository(args);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
      }
      case "get_file_contents": {
        const args = GetFileContentsSchema.parse(request.params.arguments);
        const contents = await getFileContents(
          args.owner,
          args.repo,
          args.path,
          args.branch
        );
        return {
          content: [{ type: "text", text: JSON.stringify(contents, null, 2) }]
        };
      }
      case "create_or_update_file": {
        const args = CreateOrUpdateFileSchema.parse(request.params.arguments);
        const result = await createOrUpdateFile(
          args.owner,
          args.repo,
          args.path,
          args.content,
          args.message,
          args.branch,
          args.sha
        );
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
      }
      case "push_files_content": {
        const args = PushFilesContentSchema.parse(request.params.arguments);
        const result = await pushFilesContent(
          args.owner,
          args.repo,
          args.branch,
          args.files,
          args.message
        );
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
      }
      case "push_files_from_path": {
        const args = PushFilesFromPathSchema.parse(request.params.arguments);
        const result = await pushFilesFromPath(
          args.owner,
          args.repo,
          args.branch,
          args.files,
          args.message
        );
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
      }
      case "create_issue": {
        const args = CreateIssueSchema.parse(request.params.arguments);
        const { owner, repo, ...options } = args;
        const issue = await createIssue(owner, repo, options);
        return {
          content: [{ type: "text", text: JSON.stringify(issue, null, 2) }]
        };
      }
      case "create_pull_request": {
        const args = CreatePullRequestSchema.parse(request.params.arguments);
        const pullRequest = await createPullRequest(args);
        return {
          content: [{ type: "text", text: JSON.stringify(pullRequest, null, 2) }]
        };
      }
      case "search_code": {
        const args = SearchCodeSchema.parse(request.params.arguments);
        const results = await searchCode(args);
        return {
          content: [{ type: "text", text: JSON.stringify(results, null, 2) }]
        };
      }
      case "search_issues": {
        const args = SearchIssuesSchema.parse(request.params.arguments);
        const results = await searchIssues(args);
        return {
          content: [{ type: "text", text: JSON.stringify(results, null, 2) }]
        };
      }
      case "search_users": {
        const args = SearchUsersSchema.parse(request.params.arguments);
        const results = await searchUsers(args);
        return {
          content: [{ type: "text", text: JSON.stringify(results, null, 2) }]
        };
      }
      case "list_issues": {
        const args = ListIssuesOptionsSchema.parse(request.params.arguments);
        const { owner, repo, ...options } = args;
        const result = await listIssues(owner, repo, options);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
      }
      case "update_issue": {
        const args = UpdateIssueOptionsSchema.parse(request.params.arguments);
        const { owner, repo, issue_number, ...options } = args;
        const result = await updateIssue(owner, repo, issue_number, options);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
      }
      case "add_issue_comment": {
        const args = IssueCommentSchema.parse(request.params.arguments);
        const { owner, repo, issue_number, body } = args;
        const result = await addIssueComment(owner, repo, issue_number, body);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
      }
      case "list_commits": {
        const args = ListCommitsSchema.parse(request.params.arguments);
        const results = await listCommits(
          args.owner,
          args.repo,
          args.page,
          args.perPage,
          args.sha
        );
        return {
          content: [{ type: "text", text: JSON.stringify(results, null, 2) }]
        };
      }
      case "get_issue": {
        const args = GetIssueSchema.parse(request.params.arguments);
        const issue = await getIssue(args.owner, args.repo, args.issue_number);
        return {
          content: [{ type: "text", text: JSON.stringify(issue, null, 2) }]
        };
      }
      default:
        throw new Error(`Unknown tool: ${request.params.name}`);
    }
  } catch (error) {
    if (error instanceof z9.ZodError) {
      throw new Error(`Invalid input: ${JSON.stringify(error.errors)}`);
    }
    if (isGitHubError(error)) {
      throw new Error(formatGitHubError(error));
    }
    throw error;
  }
});
async function runServer() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("GitHub MCP Server running on stdio");
}
runServer().catch((error) => {
  console.error("Fatal error in main():", error);
  process.exit(1);
});
