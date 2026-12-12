// Filling a note template for new titles, free of Obsidian.

export const TEMPLATE_KEYS = [
	"date",
	"time",
	"title",
	"media",
	"category",
	"creator",
	"folder",
	"folderUrl",
	"parent",
	"parentName",
] as const;
export type TemplateValues = Record<(typeof TEMPLATE_KEYS)[number], string>;

/** The text with every {{key}} replaced; unknown keys stay as they are. In the properties each value stays one valid YAML value. */
export function fillTemplate(template: string, values: TemplateValues): string {
	const fill = (text: string, inYaml: boolean) =>
		text
			.split("\n")
			.map((line) =>
				line.replace(
					/\{\{\s*([A-Za-z]+)\s*\}\}/g,
					(match: string, key: string, at: number) => {
						if (!(TEMPLATE_KEYS as readonly string[]).includes(key))
							return match;
						const value = values[key as keyof TemplateValues];
						return inYaml ? yamlInLine(value, line.slice(0, at)) : value;
					},
				),
			)
			.join("\n");
	const fm = /^(---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/.exec(template);
	if (!fm) return fill(template, false);
	return (
		fm[1] +
		fill(fm[2], true) +
		fm[3] +
		fill(template.slice(fm[0].length), false)
	);
}

/** A value for a placeholder in a YAML line: escaped inside quotes, else plain when safe, else double-quoted. */
function yamlInLine(value: string, before: string): string {
	let doubles = 0;
	let singles = 0;
	for (let i = 0; i < before.length; i++) {
		if (before[i] === '"' && before[i - 1] !== "\\") doubles++;
		if (before[i] === "'") singles++;
	}
	if (doubles % 2 === 1) return JSON.stringify(value).slice(1, -1);
	if (singles % 2 === 1) return value.replace(/'/g, "''").replace(/\n/g, " ");
	// Inside a link or flow list ([[…]], [a, b]) the value is part of a larger value: keep it as it is.
	if (/\[[^\]]*$/.test(before)) return value;
	return /^[\w./-]+(?: [\w./-]+)*$/.test(value) &&
		!/^(true|false|null|yes|no|on|off|~)$/i.test(value)
		? value
		: JSON.stringify(value);
}
