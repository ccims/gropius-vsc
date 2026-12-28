/**
 * Answers any query of the schema from a set of linked objects: lists become connections with paging, filters and
 * order, and what a fixture leaves out gets a default if the schema allows none.
 */
import {
    getNamedType,
    getNullableType,
    GraphQLError,
    isAbstractType,
    isEnumType,
    isInputObjectType,
    isListType,
    isNonNullType,
    isObjectType
} from "graphql";

/** @typedef {{ __typename: string, id: string, [field: string]: unknown }} Entity */

/**
 * @param {import("graphql").GraphQLSchema} schema
 * @param {Map<string, Entity>} entities
 * @param {Record<string, (input: any) => object>} mutations
 */
export function createResolver(schema, entities, mutations) {
    const ofType = (type) => {
        const names = new Set((isAbstractType(type) ? schema.getPossibleTypes(type) : [type]).map(({ name }) => name));
        return [...entities.values()].filter(({ __typename }) => names.has(__typename));
    };

    const queries = (args, info) => {
        const type = getNamedType(info.returnType);
        if (info.fieldName === "node") {
            return entities.get(args.id) ?? null;
        }
        if (info.fieldName.startsWith("search")) {
            // the operators of the search syntax are ignored, every word has to occur
            const text = args.query.replace(/\b(AND|OR|NOT)\b/g, " ").toLowerCase();
            const words = text.match(/[\p{L}\p{N}]+/gu) ?? [];
            return ofType(type)
                .filter((entity) => matches(entity, args.filter))
                .filter((entity) => words.every((word) => searchText(entity).includes(word)))
                .slice(args.skip ?? 0, (args.skip ?? 0) + args.first);
        }
        return isConnection(type) ? ofType(getNamedType(type.getFields().nodes.type)) : undefined;
    };

    return (source, args, _context, info) => {
        const { fieldName, parentType, returnType } = info;
        if (parentType === schema.getMutationType()) {
            if (!mutations[fieldName]) {
                throw new GraphQLError(`The mock does not implement the mutation ${fieldName}`);
            }
            return mutations[fieldName](args.input);
        }
        const type = getNamedType(returnType);
        let value = parentType === schema.getQueryType() ? queries(args, info) : undefined;
        value ??= source?.[fieldName];
        if (typeof value === "function") {
            value = value.call(source, args);
        }
        if (isConnection(type)) {
            return connection(/** @type {Entity[]} */ (value ?? []), args);
        }
        if (fieldName === "templatedField") {
            return source.templatedFields?.find(({ name }) => name === args.name)?.value ?? null;
        }
        return value ?? defaultValue(returnType, fieldName);
    };
}

function isConnection(type) {
    return isObjectType(type) && type.name.endsWith("Connection") && "nodes" in type.getFields();
}

function connection(all, { filter, orderBy, skip = 0, first, last, after, before }) {
    const sorted = sort(
        all.filter((entity) => matches(entity, filter)),
        orderBy
    );
    let start = skip + (after == null ? 0 : Number(after) + 1);
    let end = before == null ? sorted.length : Number(before);
    if (first != null) {
        end = Math.min(end, start + first);
    }
    if (last != null) {
        start = Math.max(start, end - last);
    }
    const nodes = sorted.slice(start, end);
    return {
        nodes,
        edges: nodes.map((node, index) => ({ node, cursor: String(start + index) })),
        totalCount: sorted.length,
        pageInfo: {
            startCursor: nodes.length > 0 ? String(start) : null,
            endCursor: nodes.length > 0 ? String(start + nodes.length - 1) : null,
            hasPreviousPage: start > 0,
            hasNextPage: end < sorted.length
        }
    };
}

const operators = {
    eq: (value, expected) => value === expected,
    in: (value, expected) => expected.includes(value),
    contains: (value, expected) => value.toLowerCase().includes(expected.toLowerCase()),
    startsWith: (value, expected) => value.startsWith(expected),
    endsWith: (value, expected) => value.endsWith(expected),
    matches: (value, expected) => new RegExp(expected).test(value),
    lt: (value, expected) => value < expected,
    lte: (value, expected) => value <= expected,
    gt: (value, expected) => value > expected,
    gte: (value, expected) => value >= expected,
    any: (value, filter) => value.some((item) => matches(item, filter)),
    all: (value, filter) => value.every((item) => matches(item, filter)),
    none: (value, filter) => !value.some((item) => matches(item, filter))
};

/** The filters of Gropius: fields of a node are nested, `and`, `or` and `not` combine them */
function matches(value, filter) {
    return Object.entries(filter ?? {}).every(([key, condition]) => {
        if (condition === null) {
            return value?.[key] == null;
        }
        switch (key) {
            case "and":
                return condition.every((part) => matches(value, part));
            case "or":
                return condition.some((part) => matches(value, part));
            case "not":
                return !matches(value, condition);
        }
        if (key in operators && (typeof value !== "object" || Array.isArray(value))) {
            return value !== undefined && operators[key](value, condition);
        }
        const nested = value?.[key];
        const isList = "any" in condition || "all" in condition || "none" in condition;
        return matches(nested ?? (isList ? [] : undefined), condition);
    });
}

function sort(entities, orderBy) {
    const orders = (orderBy ?? []).map(({ field, direction }) => ({
        path: fieldPath(field),
        sign: direction === "DESC" ? -1 : 1
    }));
    return entities.toSorted((a, b) => {
        for (const { path, sign } of orders) {
            const [left, right] = [a, b].map((entity) => path.reduce((value, key) => value?.[key], entity) ?? "");
            if (left !== right) {
                return left < right ? -sign : sign;
            }
        }
        return 0;
    });
}

/** `CREATED_AT` is a field, `STATE_NAME` a field of a node */
function fieldPath(order) {
    const nested = /^(STATE|TYPE|PRIORITY|TEMPLATE)_(.+)$/.exec(order);
    return (nested ? nested.slice(1) : [order]).map((name) =>
        name.toLowerCase().replace(/_(\w)/g, (_match, letter) => letter.toUpperCase())
    );
}

function searchText({ name, title, username, displayName, version, file }) {
    return [name, title, username, displayName, version, file].join(" ").toLowerCase();
}

function defaultValue(type, fieldName) {
    if (!isNonNullType(type)) {
        return null;
    }
    const nullable = getNullableType(type);
    if (isListType(nullable)) {
        return [];
    }
    if (isEnumType(nullable)) {
        return nullable.getValues()[0].value;
    }
    if (isObjectType(nullable) || isAbstractType(nullable) || isInputObjectType(nullable)) {
        // values without an id, like SyncProvenance, consist of defaults
        return isObjectType(nullable) && !("id" in nullable.getFields()) ? {} : null;
    }
    const defaults = {
        Boolean: fieldName === "hasPermission",
        String: "",
        Int: 0,
        Float: 0,
        DateTime: "2026-01-01T12:00:00Z",
        URL: "https://example.org/",
        Color: "#808080"
    };
    return defaults[nullable.name] ?? null;
}
