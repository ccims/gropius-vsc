import * as vscode from "vscode";
import type { ComponentMapping, Services, Session } from "../services";
import { ComponentNode, registerComponentTree } from "./componentTree";
import { mapFolder } from "./mapFolder";
import { MappingService } from "./mappingService";

export function registerMapping(
    context: vscode.ExtensionContext,
    services: Pick<Services, "log" | "session" | "api">
): ComponentMapping {
    const mapping = new MappingService(services);
    const command = (name: string, run: (argument: unknown) => Thenable<unknown>) =>
        vscode.commands.registerCommand(name, async (argument: unknown) => {
            try {
                await run(argument);
            } catch (error) {
                services.log.error(name, error);
                void vscode.window.showErrorMessage(error instanceof Error ? error.message : String(error));
            }
        });
    context.subscriptions.push(
        mapping,
        registerComponentTree(mapping),
        command("gropius.mapFolder", (argument) => mapFolder(mapping, services.api, argument)),
        command("gropius.refresh", () =>
            vscode.window.withProgress({ location: { viewId: "gropius.components" } }, () => mapping.refreshAll())
        ),
        command("gropius.openComponentInBrowser", async (argument) => {
            const url = argument instanceof ComponentNode && componentUrl(services.session, argument);
            if (url) await vscode.env.openExternal(vscode.Uri.parse(url));
        })
    );
    void mapping.refresh();
    return mapping;
}

export function componentUrl({ url }: Pick<Session, "url">, { scope }: ComponentNode): string | undefined {
    if (!url) return undefined;
    const component = `${url}/components/${scope.componentId}`;
    return scope.version ? `${component}/versions/${scope.version.id}` : component;
}
