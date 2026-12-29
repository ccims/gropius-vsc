import type { ResolveImage } from "../ui/types";

/** Every image is only loaded once, however often its text is rendered */
export function cachedImages(load: ResolveImage): ResolveImage {
    const images = new Map<string, Promise<string | undefined>>();
    return (id) => {
        let image = images.get(id);
        if (!image) {
            image = load(id);
            images.set(id, image);
            // tried again when the text is shown the next time
            image.catch(() => images.delete(id));
        }
        return image;
    };
}
