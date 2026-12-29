import { Uri } from "vscode";
import { isWithin, nameOf, pathWithin } from "../mapping/uris";
import type { MappedComponent } from "../services";

const portableScheme = "gropius-file";

type Mapped = Pick<MappedComponent, "uri" | "componentId" | "projectId">;

export type ArtefactAddress =
    | {
          kind: "file";
          /** Relative to the component, or the absolute path of an address of an older version */
          path: string;
          /** Where the file can be, the best place first */
          candidates: Uri[];
          /** The path is known, so it is the file in every folder the component is mapped to. Otherwise it was guessed. */
          portable: boolean;
      }
    | { kind: "web"; url: string }
    | { kind: "unknown" };

/** @returns the address of a file that is valid on every machine, undefined if the file is not part of the component */
export function toArtefactUrl(uri: Uri, component: Mapped): string | undefined {
    if (!isWithin(uri, component.uri)) {
        return undefined;
    }
    // the component can be a single file
    const path = pathWithin(uri, component.uri).slice(1) || nameOf(uri);
    return `${portableScheme}://${component.componentId}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

/**
 * @param trackableId the component or project of the artefact
 * @param components what is mapped in this workspace
 */
export function parseArtefactUrl(url: string, trackableId: string, components: readonly Mapped[]): ArtefactAddress {
    const parsed = URL.canParse(url) ? new URL(url) : undefined;
    switch (parsed?.protocol) {
        case "http:":
        case "https:":
            return { kind: "web", url };
        case `${portableScheme}:`: {
            const segments = pathSegments(parsed);
            return segments
                ? {
                      kind: "file",
                      path: segments.join("/"),
                      candidates: components
                          .filter((component) => component.componentId === parsed.host)
                          .flatMap(({ uri }) => below(uri, segments)),
                      portable: true
                  }
                : { kind: "unknown" };
        }
        case "file:": {
            const segments = pathSegments(parsed);
            return segments
                ? {
                      kind: "file",
                      path: absolutePath(segments),
                      candidates: absoluteCandidates(
                          parsed.host,
                          segments,
                          components.filter(
                              ({ componentId, projectId }) => componentId === trackableId || projectId === trackableId
                          )
                      ),
                      portable: false
                  }
                : { kind: "unknown" };
        }
        default:
            return { kind: "unknown" };
    }
}

/** @returns the file of the workspace an address stands for */
export async function resolveArtefact(
    address: ArtefactAddress,
    exists: (uri: Uri) => Promise<boolean>
): Promise<Uri | undefined> {
    for (const candidate of address.kind === "file" ? address.candidates : []) {
        if (await exists(candidate)) {
            return candidate;
        }
    }
    return undefined;
}

/** @returns the decoded path; undefined if it is broken or tries to leave its folder */
function pathSegments(url: URL): string[] | undefined {
    let segments: string[];
    try {
        segments = url.pathname.split("/").map(decodeURIComponent);
    } catch {
        return undefined;
    }
    // encoded separators are part of a name here, but not for the file system
    const leaves = segments.some((segment) => segment.split(/[/\\]/).includes("..") || segment.includes("\0"));
    const names = segments.filter((segment) => segment !== "");
    return leaves || names.length === 0 ? undefined : names;
}

function absoluteCandidates(host: string, segments: string[], components: readonly Mapped[]): Uri[] {
    const candidates: Uri[] = [];
    // opening a file of a foreign host would sign in there on Windows
    const sameHost = components.find(({ uri }) => uri.scheme === "file" && uri.authority === host);
    if (sameHost) {
        candidates.push(sameHost.uri.with({ path: absolutePath(segments) }));
    }
    for (let start = 0; start < segments.length; start++) {
        const end = segments.slice(start);
        candidates.push(...components.flatMap(({ uri }) => below(uri, end)));
    }
    return candidates;
}

function below(root: Uri, segments: string[]): Uri[] {
    const file = Uri.joinPath(root, ...segments);
    // the component can be a single file
    return segments.length === 1 && nameOf(root) === segments[0] ? [root, file] : [file];
}

function absolutePath(segments: string[]): string {
    return `/${segments.join("/")}`;
}
