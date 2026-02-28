// operations/files.ts
import { z as z2 } from "zod";
import { promises as fs } from "fs";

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

// operations/files.ts
var FileContentSchema = z2.object({
  path: z2.string(),
  content: z2.string()
});
var FilePathSchema = z2.object({
  path: z2.string(),
  filepath: z2.string()
});
var CreateOrUpdateFileSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  path: z2.string().describe("Path where to create/update the file"),
  content: z2.string().describe("Content of the file"),
  message: z2.string().describe("Commit message"),
  branch: z2.string().describe("Branch to create/update the file in"),
  sha: z2.string().optional().describe("SHA of the file being replaced (required when updating existing files)")
});
var GetFileContentsSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  path: z2.string().describe("Path to the file or directory"),
  branch: z2.string().optional().describe("Branch to get contents from")
});
var PushFilesContentSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  branch: z2.string().describe("Branch to push to (e.g., 'main' or 'master')"),
  files: z2.array(FileContentSchema).describe("Array of files to push with their content"),
  message: z2.string().describe("Commit message")
});
var PushFilesFromPathSchema = z2.object({
  owner: z2.string().describe("Repository owner (username or organization)"),
  repo: z2.string().describe("Repository name"),
  branch: z2.string().describe("Branch to push to (e.g., 'main' or 'master')"),
  files: z2.array(FilePathSchema).describe("Array of files to push from filesystem paths"),
  message: z2.string().describe("Commit message")
});
var GitHubCreateUpdateFileResponseSchema = z2.object({
  content: GitHubFileContentSchema.nullable(),
  commit: z2.object({
    sha: z2.string(),
    node_id: z2.string(),
    url: z2.string(),
    html_url: z2.string(),
    author: GitHubAuthorSchema,
    committer: GitHubAuthorSchema,
    message: z2.string(),
    tree: z2.object({
      sha: z2.string(),
      url: z2.string()
    }),
    parents: z2.array(
      z2.object({
        sha: z2.string(),
        url: z2.string(),
        html_url: z2.string()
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
export {
  CreateOrUpdateFileSchema,
  FileContentSchema,
  FilePathSchema,
  GetFileContentsSchema,
  GitHubCreateUpdateFileResponseSchema,
  PushFilesContentSchema,
  PushFilesFromPathSchema,
  createOrUpdateFile,
  getFileContents,
  pushFilesContent,
  pushFilesFromPath
};
