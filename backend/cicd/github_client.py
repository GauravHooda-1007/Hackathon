"""
github_client.py — Wrapper around PyGithub for all GitHub API operations.
All credentials loaded from environment variables.
"""

import os
import logging
from github import Github, GithubException

logger = logging.getLogger(__name__)

_repo = None


def get_repo():
    """
    Return the authenticated PyGithub Repository object.
    Cached as a module-level singleton after first call.
    """
    global _repo
    if _repo is None:
        pat = os.getenv("GITHUB_PAT")
        owner = os.getenv("GITHUB_REPO_OWNER")
        name = os.getenv("GITHUB_REPO_NAME")
        if not all([pat, owner, name]):
            raise RuntimeError(
                "Missing GITHUB_PAT, GITHUB_REPO_OWNER, or GITHUB_REPO_NAME env vars"
            )
        g = Github(pat)
        _repo = g.get_repo(f"{owner}/{name}")
    return _repo


def get_pr_diff(pr_number: int) -> str:
    """
    Fetch the pull request by number and return the raw unified diff string.
    Raises ValueError if PR not found.
    """
    try:
        repo = get_repo()
        pr = repo.get_pull(pr_number)
        # Get all changed files and build unified diff
        files = pr.get_files()
        diff_parts = []
        for f in files:
            if f.patch:
                diff_parts.append(
                    f"--- a/{f.filename}\n+++ b/{f.filename}\n{f.patch}"
                )
        return "\n".join(diff_parts)
    except GithubException as e:
        if e.status == 404:
            raise ValueError(f"PR #{pr_number} not found") from e
        raise


def get_base_branch_file(pr_number: int, file_path: str) -> str | None:
    """
    Fetch the content of a file from the BASE branch of the given PR.
    Returns file content as string, or None if not found.
    """
    try:
        repo = get_repo()
        pr = repo.get_pull(pr_number)
        base_ref = pr.base.ref
        contents = repo.get_contents(file_path, ref=base_ref)
        return contents.decoded_content.decode("utf-8")
    except GithubException:
        return None


def post_pr_comment(pr_number: int, comment_body: str) -> bool:
    """
    Post a comment to the given PR. Returns True on success, False on failure.
    Never raises — all exceptions caught.
    """
    try:
        repo = get_repo()
        issue = repo.get_issue(pr_number)
        issue.create_comment(comment_body)
        return True
    except Exception as e:
        logger.error(f"Failed to post comment on PR #{pr_number}: {e}")
        return False
