import createDOMPurify from "dompurify";
import { marked } from "marked";

const ATTACHMENT = /^gropius-attachment:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;
const IMAGE_URL = /^(?:https:|data:image\/)/i;
const LINK_URL = /^(?:https?:|mailto:|gropius-attachment:)/i;
/** DOMPurify checks most attributes with it, so it also has to allow values that are no URL (the end is its default) */
const ALLOWED_VALUE = /^(?:(?:https?|mailto|gropius-attachment):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;

const allowedTags =
    "a b blockquote br code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img input ins kbd li ol p pre q s samp small span strike strong sub summary sup table tbody td tfoot th thead tr tt u ul var";
const allowedAttributes = "align alt checked colspan height href open rowspan src start title type width";

const purify = createDOMPurify(window);

purify.addHook("afterSanitizeAttributes", (element) => {
    if (element.tagName === "IMG") {
        const source = element.getAttribute("src") ?? "";
        const attachment = ATTACHMENT.exec(source)?.[1];
        if (attachment) {
            element.setAttribute("data-attachment", attachment);
        }
        if (!IMAGE_URL.test(source)) {
            element.removeAttribute("src");
        }
    } else if (element.tagName === "A") {
        const url = element.getAttribute("href") ?? "";
        if (!LINK_URL.test(url)) {
            element.removeAttribute("href");
        } else if (!element.hasAttribute("title")) {
            element.setAttribute("title", url);
        }
    } else if (element.tagName === "INPUT") {
        // only the check boxes of task lists
        if (element.getAttribute("type") !== "checkbox") {
            element.remove();
        }
        element.setAttribute("disabled", "");
    }
});

/**
 * @returns the sanitised document. Images that are attachments have no `src` yet, but their id in `data-attachment`.
 */
export function renderMarkdown(source: string): DocumentFragment {
    const html = marked.parse(source, { async: false, gfm: true, breaks: true });
    const content = purify.sanitize(html, {
        ALLOWED_TAGS: allowedTags.split(" "),
        ALLOWED_ATTR: allowedAttributes.split(" "),
        ALLOW_DATA_ATTR: false,
        ALLOWED_URI_REGEXP: ALLOWED_VALUE,
        RETURN_DOM_FRAGMENT: true
    });
    // it is null for an empty text
    return content ?? document.createDocumentFragment();
}
