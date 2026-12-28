import type { ArtefactIssue } from "./model";

/** The colours the web frontend uses for the state of issues, in light and dark themes */
export const openColor = "#00BA39";
export const closedColor = "#FF0036";
const neutralColor = "#888888";

/** Link of Material Design Icons: an artefact without an issue */
const linkPath =
    "M3.9,12C3.9,10.29 5.29,8.9 7,8.9H11V7H7A5,5 0 0,0 2,12A5,5 0 0,0 7,17H11V15.1H7C5.29,15.1 3.9,13.71 3.9,12M8,13H16V11H8V13M17,7H13V8.9H17C18.71,8.9 20.1,10.29 20.1,12C20.1,13.71 18.71,15.1 17,15.1H13V17H17A5,5 0 0,0 22,12A5,5 0 0,0 17,7Z";

/** @returns the address of the icon of the first issue, with a dot if there are more */
export function issuesIcon(issues: ArtefactIssue[]): string {
    const [issue] = issues;
    const color = issue ? (issue.isOpen ? openColor : closedColor) : neutralColor;
    const path = escapeAttribute(issue?.iconPath ?? linkPath);
    const more = issues.length > 1 ? `<circle cx="20" cy="20" r="4" fill="${color}"/>` : "";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${color}" d="${path}"/>${more}</svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function escapeAttribute(text: string): string {
    return text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);
}
