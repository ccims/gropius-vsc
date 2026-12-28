import type { DetailsAffectedEntityFragment, SearchAffectedEntitiesQuery } from "../../../gql/graphql";
import type { AffectedEntity } from "../../../shared/issueApi";
import type { MappedComponent } from "../../services";

type FoundEntity = SearchAffectedEntitiesQuery["searchAffectedByIssues"][number];

export function affectedEntity(entity: DetailsAffectedEntityFragment): AffectedEntity {
    const { id } = entity;
    switch (entity.__typename) {
        case "Component":
        case "Project":
        case "InterfaceSpecification":
            return { id, kind: entity.__typename, name: entity.name, description: entity.description };
        case "InterfacePart":
            return {
                id,
                kind: "InterfacePart",
                name: `${entity.partOf.interfaceSpecification.name}: ${entity.name}`,
                description: entity.description
            };
        case "ComponentVersion":
            return componentVersion(entity.component, entity);
        case "InterfaceSpecificationVersion":
            return specificationVersion(entity.interfaceSpecification, entity);
        case "Interface": {
            const { componentVersion, interfaceSpecificationVersion: specification } = entity.interfaceDefinition;
            return {
                id,
                kind: "Interface",
                name: `${specification.interfaceSpecification.name} ${specification.version}`,
                description: `Interface of ${componentVersion.component.name} ${componentVersion.version}`
            };
        }
    }
}

/** A found entity with those that belong to it, but have no name to be found by: versions and interfaces */
export function withVersions(entity: FoundEntity): AffectedEntity[] {
    const found = affectedEntity(entity);
    if (entity.__typename === "Component") {
        return [found, ...entity.versions.nodes.map((version) => componentVersion(entity, version))];
    }
    if (entity.__typename === "InterfaceSpecification") {
        return [
            found,
            ...entity.versions.nodes.flatMap((version) => [
                specificationVersion(entity, version),
                ...version.interfaceDefinitions.nodes.flatMap(({ visibleInterface }) =>
                    visibleInterface ? [affectedEntity(visibleInterface)] : []
                )
            ])
        ];
    }
    return [found];
}

export function mappedEntities(component: MappedComponent): AffectedEntity[] {
    const { componentId, name, description, versions } = component;
    return [
        { id: componentId, kind: "Component", name, description },
        ...versions.map((version) => componentVersion(component, version))
    ];
}

interface Described {
    name: string;
    description: string;
}

interface Version {
    id: string;
    version: string;
}

function componentVersion({ name, description }: Described, { id, version }: Version): AffectedEntity {
    return { id, kind: "ComponentVersion", name: `${name} ${version}`, description };
}

function specificationVersion({ name, description }: Described, { id, version }: Version): AffectedEntity {
    return { id, kind: "InterfaceSpecificationVersion", name: `${name} ${version}`, description };
}
