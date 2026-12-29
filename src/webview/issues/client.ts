import type { IssueListApi, IssueListEvents } from "../../shared/issueListApi";
import { connect } from "../extensionClient";

export const client = connect<IssueListApi, IssueListEvents>();
