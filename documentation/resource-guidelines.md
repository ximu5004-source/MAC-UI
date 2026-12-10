# MAC UI — Resource Guidelines

MAC UI accepts local widgets, plugins and wallpapers. The built-in theme and system icon pack also use the resource model.

---

## Table of Contents

1. [What is a Resource?](#1-what-is-a-resource)
2. [Resource Kinds](#2-resource-kinds)
3. [Resource ID — Naming Your Resource](#3-resource-id--naming-your-resource)
4. [Metadata — Describing Your Resource](#4-metadata--describing-your-resource)
5. [Supporting Multiple Languages](#5-supporting-multiple-languages)
6. [Extended YAML — Splitting Your Files](#6-extended-yaml--splitting-your-files)
   - [!include — embed a file as text](#include--embed-a-file-as-text)
   - [!extend — embed a YAML file](#extend--embed-a-yaml-file)
7. [Folder Structure](#7-folder-structure)
8. [Loading and Unloading Resources](#8-loading-and-unloading-resources)
9. [Bundling for Publication](#9-bundling-for-publication)

---

## 1. What is a Resource?

A **resource** is a folder (or a single file) that you create and that MAC UI can load to add new visuals or
functionality. You write a `metadata.yml` file that describes your resource, and optionally other files (stylesheets,
scripts, translations) that it references.

Use the CLI to load a local development copy into the running app or bundle a resource for sharing.

---

## 2. Resource Kinds

Choose the kind that matches what you want to create:

| Kind        | What it does                                                        |
| ----------- | ------------------------------------------------------------------- |
| `Theme`     | Customizes the look of widgets with CSS styles and color variables. |
| `Widget`    | A new UI component with its own HTML, JS, CSS, and user settings.   |
| `Plugin`    | Adds functionality to an existing widget (e.g. a toolbar button).   |
| `IconPack`  | Provides application and file icons inside MAC UI.                 |
| `Wallpaper` | An image, video, or CSS-animated wallpaper.                         |

Each kind shares the same basic structure described in this guide, and then adds its own specific fields. Separate
guidelines cover each kind in detail.

---

## 3. Resource ID — Naming Your Resource

Every resource needs a unique ID. You choose this ID yourself when you create the resource. The format is:

```
@your-username/resource-name
```

Examples:

```
@johndoe/my-dark-theme
@johndoe/weather-widget
@acme/corporate-icons
```

**Rules:**

- Must start with `@`.
- Your username: 3–32 characters, letters, digits and hyphens, must start and end with a letter or digit.
- The resource name: at least 3 characters, letters, digits and hyphens, must start and end with a letter or digit.

---

## 4. Metadata — Describing Your Resource

Every resource has a `metadata` block. The settings page displays its name and description.

```yaml
metadata:
  # Name shown in the UI (required)
  displayName: My Dark Theme

  # Short description (required)
  description: A clean dark theme for all widgets.

  # Keywords that help users find your resource
  tags:
    - dark
    - minimal
    - toolbar

  # Oldest MAC UI version your resource is compatible with (optional)
  appTargetVersion: [1, 11, 0]
```

Set both `displayName` and `description` for each resource.

---

## 5. Supporting Multiple Languages

`displayName`, `description`, and any user-visible text in your resource support multiple languages out of the box.

**Simple — English only:**

```yaml
displayName: My Dark Theme
```

**Localized — multiple languages:**

```yaml
displayName:
  en: My Dark Theme
  es: Mi Tema Oscuro
  de: Mein Dunkles Theme
  fr: Mon Thème Sombre
  pt-BR: Meu Tema Escuro
```

When a user's language is not in your list, MAC UI automatically falls back to English. **If you provide a language
map, you must always include `en`.**

Use whatever languages you are comfortable with. The more the better, but English alone is perfectly fine.

> **Automatic translation:** MAC UI ships a `macui-cli` CLI command that fills in all the supported languages in a single
> translation file. Write your source language entry first, then run:
>
> ```bash
> macui-cli resource translate <path/to/file.yml>
> ```
>
> For example, given `i18n/display_name.yml` with only:
>
> ```yaml
> en: My Dark Theme
> ```
>
> Running the command on that file will complete it with every other language MAC UI supports. If your source text is
> not in English, pass the language code explicitly:
>
> ```bash
> macui-cli resource translate i18n/display_name.yml es
> ```
>
> Run the command once per translation file. Always review the results — machine translations can be inaccurate.
>
> `displayName`/`description` are just two examples of a `ResourceText` field — the same type and the same
> `macui-cli
> resource translate` workflow apply to every user-facing label, description, and tooltip across widgets, themes,
> plugins, and shortcuts. See [ResourceText](./resource-text.md) for the full reference.

---

## 6. Extended YAML — Splitting Your Files

Resource files are written in YAML. MAC UI extends standard YAML with two special tags that let you pull in content
from other files. This keeps your main `metadata.yml` clean and each piece of content in its own focused file.

### `!include` — embed a file as text

Reads a file and inserts its content as a text string.

```yaml
key: !include path/to/file.ext
```

- The path is relative to the folder where your `metadata.yml` lives.
- **`.scss` and `.sass` files are automatically compiled to CSS** before being inserted.
- Any other file is inserted as plain text.

Typical uses:

```yaml
# A theme inserting its stylesheets
styles:
  "@macui/fancy-toolbar": !include styles/toolbar.scss
  "@macui/weg": !include styles/weg.css

# A plugin inserting its JavaScript
plugin:
  template: !include plugin/template.js
  tooltip: !include plugin/tooltip.js
```

### `!extend` — embed a YAML file

Reads another YAML file and inserts its contents as a YAML value (a map, a list, anything).

```yaml
key: !extend path/to/file.yml
```

The most common use is splitting translations into their own files:

```yaml
# metadata.yml
metadata:
  displayName: !extend i18n/display_name.yml
  description: !extend i18n/description.yml
```

```yaml
# i18n/display_name.yml
en: My Dark Theme
es: Mi Tema Oscuro
de: Mein Dunkles Theme
```

After loading, the result is exactly the same as if you had written the translations inline. `!extend` files are
themselves parsed with the same rules, so you can use `!include` and `!extend` inside them too.

**When to use each:**

| Tag        | Use it for                                        |
| ---------- | ------------------------------------------------- |
| `!include` | CSS, SCSS, JavaScript, or any text file.          |
| `!extend`  | YAML content — translations, settings lists, etc. |

---

## 7. Folder Structure

A resource can be a single `metadata.yml` file, but for anything real you will want a folder. MAC UI looks for an
entrypoint file inside the folder by checking these names in order: `metadata.yml`, `metadata.yaml`, `index.yml`,
`mod.yml`, `main.yml` (and their `.json` variants).

**Always name your entrypoint `metadata.yml`.** It is the clearest and most expected name.

A typical resource folder looks like this:

```
my-dark-theme/
├── metadata.yml          ← entrypoint: id, metadata, kind-specific fields
├── i18n/
│   ├── display_name.yml  ← translations for the name
│   └── description.yml   ← translations for the description
└── styles/
    ├── toolbar.scss       ← styles referenced with !include
    └── weg.scss
```

There are no other required files or folder names — only `metadata.yml` is mandatory. The rest is entirely up to you,
though following a consistent layout (like the one above) makes maintenance easier.

---

## 8. Loading and Unloading Resources

While developing a resource you can load it into a running MAC UI instance directly from any folder on your machine
using `macui-cli` — no need to copy files anywhere.

### Load

```bash
macui-cli resource load <kind> <path>
```

- `<kind>` — one of: `widget`, `plugin`, `wallpaper`
- `<path>` — absolute or relative path to the resource file or folder

Examples:

```bash
macui-cli resource load widget ./my-clock
macui-cli resource load widget C:\Users\me\projects\my-clock
macui-cli resource load plugin ./my-plugin/mod.yml
```

The resource is registered immediately and available in MAC UI settings without restarting the app. **MAC UI must
be running** for this command to work.

### Unload

```bash
macui-cli resource unload <kind> <path>
```

Removes the resource from the registry using the same path you used to load it.

```bash
macui-cli resource unload widget ./my-clock
```

> Loaded resources are registered for the current session. After restarting MAC UI you will need to load them again,
> or install them permanently through the settings panel.

---

## 9. Bundling for Publication

Bundle a widget, plugin or wallpaper to share its files and metadata together.

~~~sh
macui-cli resource bundle widget ./my-clock
~~~

The CLI writes a timestamped `.maui` file inside the input folder, or beside the input file.
