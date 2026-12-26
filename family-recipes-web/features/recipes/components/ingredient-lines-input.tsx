"use client";

import { Plus, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { editableRowClassName, editableRowListClassName } from "@/features/recipes/components/field-styles";
import type { IngredientLine } from "@/features/recipes/mappers/ingredient-line";

type IngredientLinesInputProps = {
  lines: IngredientLine[];
  onChange: (lines: IngredientLine[]) => void;
  onBlur?: () => void;
  // Error messages by line id, shown under that line.
  errors?: Record<string, string>;
};

type PendingFocus = { index: number; caret: number };

export const createIngredientLine = (text = ""): IngredientLine => ({ id: crypto.randomUUID(), text });

// "- 2 dl mjölk" or "• 2 dl mjölk" from a pasted list: the bullet is not part of the ingredient.
const withoutBullet = (line: string) => line.replace(/^\s*[-–•*·]\s+/, "").trim();

// Every ingredient is one line in one shared field, like the steps under "Gör så här". Enter starts a new
// ingredient, a pasted list becomes one ingredient per line, and long text wraps so all of it can be read.
export const IngredientLinesInput = ({ lines, onChange, onBlur, errors = {} }: IngredientLinesInputProps) => {
  const inputRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const pendingFocusRef = useRef<PendingFocus | null>(null);

  // The line to focus only exists after the parent has re-rendered with the new lines.
  useLayoutEffect(() => {
    const pendingFocus = pendingFocusRef.current;
    if (pendingFocus === null) return;

    pendingFocusRef.current = null;
    const input = inputRefs.current[pendingFocus.index];
    input?.focus();
    input?.setSelectionRange(pendingFocus.caret, pendingFocus.caret);
  });

  const replaceLines = (nextLines: IngredientLine[], focus?: PendingFocus) => {
    pendingFocusRef.current = focus ?? null;
    onChange(nextLines);
  };

  // Enter and a pasted list put line breaks into the text: every line becomes an ingredient of its own.
  // Handled here rather than on the Enter key, because some Android keyboards send no key events.
  const handleChange = (index: number, element: HTMLTextAreaElement) => {
    const value = element.value;
    const parts = value.split(/\r?\n/);

    if (parts.length === 1) {
      replaceLines(lines.map((line, lineIndex) => (lineIndex === index ? { ...line, text: value } : line)));
      return;
    }

    // More than one break is a pasted list: drop its bullets and blank lines. One break is Enter.
    const isPaste = parts.length > 2;
    const textAfterCaret = value.slice(element.selectionStart);
    // A list pasted into an empty ingredient starts in that ingredient, not on a new line under it.
    const cleaned = isPaste ? parts.map(withoutBullet).filter((part) => part !== "") : parts;

    if (cleaned.length === 0) return;
    const [first, ...rest] = cleaned;
    const nextLines = [
      ...lines.slice(0, index),
      { ...lines[index], text: first },
      ...rest.map((text) => createIngredientLine(text)),
      ...lines.slice(index + 1),
    ];
    const lastText = cleaned.at(-1) ?? "";

    replaceLines(nextLines, {
      index: index + rest.length,
      caret: Math.max(0, lastText.length - (textAfterCaret.includes("\n") ? 0 : textAfterCaret.length)),
    });
  };

  const removeLine = (index: number) => {
    if (lines.length === 1) {
      replaceLines([{ ...lines[0], text: "", source: undefined }], { index: 0, caret: 0 });
      return;
    }

    const nextIndex = Math.max(0, index - 1);
    replaceLines(
      lines.filter((_, lineIndex) => lineIndex !== index),
      { index: nextIndex, caret: lines[nextIndex === index ? index + 1 : nextIndex].text.length },
    );
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLTextAreaElement>) => {
    const element = event.currentTarget;

    // Backspace in an empty ingredient removes it, like deleting an empty line in a list.
    if (event.key === "Backspace" && element.value === "" && lines.length > 1) {
      event.preventDefault();
      removeLine(index);
    }
  };

  const addLine = () => {
    const lastLine = lines.at(-1);

    // An empty last line is reused instead of adding another empty one under it.
    if (lastLine && lastLine.text.trim() === "") {
      replaceLines(lines, { index: lines.length - 1, caret: 0 });
      return;
    }

    replaceLines([...lines, createIngredientLine()], { index: lines.length, caret: 0 });
  };

  return (
    <div className="flex flex-col gap-3">
      <ul className={editableRowListClassName}>
        {lines.map((line, index) => {
          const error = errors[line.id];
          const errorId = `ingredient-line-${line.id}-error`;

          return (
            <li key={line.id} className="py-1">
              <div data-invalid={Boolean(error) || undefined} className={editableRowClassName}>
                <div className="flex items-start gap-1">
                  <textarea
                    ref={(element) => {
                      inputRefs.current[index] = element;
                    }}
                    rows={1}
                    value={line.text}
                    aria-label={`Ingrediens ${index + 1}`}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    placeholder={lines.length === 1 ? "t.ex. 2 dl vitt vin" : undefined}
                    autoComplete="off"
                    // Units such as "dl" and "msk" are not dictionary words: autocorrect would change them.
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    onChange={(event) => handleChange(index, event.currentTarget)}
                    onKeyDown={(event) => handleKeyDown(index, event)}
                    onBlur={onBlur}
                    // 16px text, so iOS does not zoom in. Long ingredients wrap instead of being cut off.
                    className="min-h-11 w-full min-w-0 resize-none bg-transparent py-2.5 text-base leading-6 text-foreground outline-none field-sizing-content placeholder:text-muted-foreground"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Ta bort ingrediens ${index + 1}`}
                    onClick={() => removeLine(index)}
                    className="-mr-2 size-11 shrink-0 rounded-full text-muted-foreground/70 hover:bg-destructive-surface hover:text-destructive"
                  >
                    <Trash2 aria-hidden="true" className="size-[18px]" />
                  </Button>
                </div>
                {error ? (
                  <p id={errorId} role="alert" className="pb-1.5 text-xs font-medium text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <Button
        type="button"
        variant="ghost"
        onClick={addLine}
        className="h-12 w-full rounded-full border-2 border-dashed border-primary/25 bg-card text-primary transition-colors hover:border-primary/35 hover:bg-secondary/40 hover:text-primary"
      >
        <Plus aria-hidden="true" />
        Lägg till ingrediens
      </Button>
    </div>
  );
};
