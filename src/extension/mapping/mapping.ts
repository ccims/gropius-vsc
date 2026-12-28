import * as vscode from "vscode";
import { registerCommand } from "../command";
import type { ComponentMapping, Services } from "../services";
import { componentUrl, openUrl } from "../webAddresses";
import { ComponentNode, registerComponentTree } from "./componentTree";
import { mapFolder } from "./mapFolder";
import { MappingService } from "./mappingService";

export function registerMapping(
    context: vscode.ExtensionContext,
    services: Pick<Services, "log" | "session" | "api" | "issues">
): ComponentMapping {
    const mapping = new MappingService(services);
    const command = (name: string, run: (argument: unknown) => Thenable<unknown>) =>
        registerCommand(services.log, name, run);
    context.subscriptions.push(
        mapping,
        registerComponentTree(mapping),
        command("gropius.mapFolder", (argument) => mapFolder(mapping, services.api, argument)),
        command("gropius.refresh", () =>
            vscode.window.withProgress({ location: { viewId: "gropius.components" } }, () => mapping.refreshAll())
        ),
        command("gropius.openComponentInBrowser", async (argument) => {
            if (!(argument instanceof ComponentNode)) return;
            const { componentId, version } = argument.scope;
            await openUrl(componentUrl(services.session, componentId, version?.id));
        })
    );
    void mapping.refresh();
    return mapping;
}
