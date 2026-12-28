import type { Comment, IssueDetails } from "../../shared/issueApi";

/** The comment with the id, or the description, which can be answered as well */
export function findComment(issue: IssueDetails, id: string | undefined): Comment | undefined {
    return [issue.description, ...issue.comments].find((comment) => comment.id === id);
}

/** Of the element that shows the comment */
export function elementId(commentId: string): string {
    return `comment-${commentId}`;
}
