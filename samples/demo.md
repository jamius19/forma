# Leafmark demo

This file exercises every feature of the viewer. Text can be **bold**, *emphasised*,
~~struck through~~, or `inline code`. A bare URL becomes a link: https://example.com.

## Headings

### Third level

#### Fourth level

##### Fifth level

###### Sixth level

## Lists

- First item
- Second item
  - Nested item
  - Another nested item
- Third item

1. Step one
2. Step two
3. Step three

### Task list

- [x] Render GFM
- [x] Highlight code
- [ ] Ship it

## Table

| Feature     | Supported | Notes                        |
| ----------- | :-------: | ---------------------------- |
| Tables      |    Yes    | Wide tables scroll sideways  |
| Task lists  |    Yes    | Read-only checkboxes         |
| Math        |    Yes    | KaTeX, loaded on demand      |
| Diagrams    |    Yes    | Mermaid, loaded on demand    |

## Blockquote

> Markdown is intended to be as easy-to-read and easy-to-write as is feasible.
> Quotes can hold `code` and *emphasis* too.

A longer quote, shaped like a security requirement:

> **V2.1.1 Password length**
>
> *Applies to: all user-set passwords.*
>
> 1. Verify that passwords are at least 12 characters long.
> 2. Verify that passwords of at least 64 characters are allowed.
> 3. Verify that spaces are kept and not truncated.
>
> Steps to test:
>
> 1. Create an account with an 11-character password and expect an error.
> 2. Create an account with a 64-character password and expect success.

## Code

```ts
interface Settings {
  width: "narrow" | "medium" | "wide" | "full";
}

export function describe(settings: Settings): string {
  return `Width is ${settings.width}`; // a comment
}
```

```python
def fibonacci(n: int) -> list[int]:
    """Return the first n Fibonacci numbers."""
    numbers = [0, 1]
    while len(numbers) < n:
        numbers.append(numbers[-1] + numbers[-2])
    return numbers[:n]
```

```java
public final class Greeter {
    private static final int TIMES = 3;

    public static void main(String[] args) {
        for (int i = 0; i < TIMES; i++) {
            System.out.println("Hello, " + args[0]);
        }
    }
}
```

```bash
pnpm install && pnpm build
echo "done: $?"
```

```json
{ "name": "leafmark", "private": true, "count": 42 }
```

```
Plain block without a language.
```

## Math

Inline math: $E = mc^2$ and $\sum_{i=1}^{n} i = \frac{n(n+1)}{2}$. Prices like $5 and $6 stay text.

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

## Diagrams

A small flowchart:

```mermaid
flowchart LR
  A[Open .md file] --> B{Plain text?}
  B -- yes --> C[Render markdown]
  B -- no --> D[Leave page alone]
```

A large diagram to test zoom, pan and fullscreen:

```mermaid
flowchart TB
  subgraph Browser
    T[Tab loads URL] --> CS[Content script]
    CS --> CHK{Path ends in .md and type is text?}
    CHK -- no --> STOP[Do nothing]
    CHK -- yes --> V[Import viewer module]
  end
  subgraph Viewer
    V --> CSS[Inject styles]
    CSS --> R[Parse markdown with marked]
    R --> H[Highlight code]
    H --> S[Sanitize with DOMPurify]
    S --> TB[Build toolbar]
    TB --> M{Has math?}
    M -- yes --> K[Load KaTeX]
    M -- no --> G{Has diagrams?}
    K --> G
    G -- yes --> MM[Load Mermaid]
    G -- no --> DONE[Done]
    MM --> DONE
  end
  subgraph Storage
    SY[(storage.sync: default width)]
    LO[(storage.local: toolbar state)]
  end
  V -.reads.-> SY
  TB -.reads and writes.-> LO
  subgraph Options page
    OP[Settings form] -.writes.-> SY
  end
  DONE --> U1[User changes width]
  DONE --> U2[User changes theme]
  DONE --> U3[User toggles raw view]
  U2 --> RR[Re-render diagrams]
```

```mermaid
sequenceDiagram
  participant U as User
  participant P as Page
  participant L as Leafmark
  U->>P: Open README.md
  P->>L: Run content script
  L-->>P: Replace text with rendered view
  U->>L: Switch to dark theme
  L-->>P: Re-render diagrams
```

## Footnotes

Leafmark supports footnotes.[^1] They link both ways.[^note]

[^1]: Footnotes use the GitHub syntax.
[^note]: Use the arrow to go back to the text.

## Links and images

- Relative link to another file: [notes](./notes.md)
- Link to a heading in this file: [Back to the table](#table)
- External link: [CommonMark spec](https://spec.commonmark.org/)

![Leafmark leaf icon](./images/leaf.svg)

---

The HTML below must be removed or made harmless by the sanitizer. Text inside removed tags stays as plain text.

<script>alert("this script must not run")</script>
<style>.lm-toolbar { display: none !important; }</style>
<form action="https://example.com"><input type="text" value="must be removed"><button>Send</button></form>
<img src="x" onerror="alert('this handler must be removed')">
<a href="javascript:alert('blocked')">This javascript link must be removed</a>
