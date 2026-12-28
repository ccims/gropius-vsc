import type { GropiusApi } from "../../services";

const ATTACHMENT_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

/** @returns the image of an attachment as `data:` URL, undefined if it is not available, no image or too large */
export async function attachmentImage(api: GropiusApi, id: string): Promise<string | undefined> {
    if (!ATTACHMENT_ID.test(id)) {
        return undefined;
    }
    const response = await api.fetch(`/api/attachments/${id}`);
    const type = response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() ?? "";
    const size = Number(response.headers.get("Content-Length") ?? 0);
    if (!response.ok || !IMAGE_TYPES.includes(type) || size > MAX_BYTES) {
        await response.body?.cancel();
        return undefined;
    }
    const content = Buffer.from(await response.arrayBuffer());
    return content.length > MAX_BYTES ? undefined : `data:${type};base64,${content.toString("base64")}`;
}
