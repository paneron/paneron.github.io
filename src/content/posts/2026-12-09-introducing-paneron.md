---
date: 2026-12-09
canonicalPath: /blog/2026-12-09-introducing-paneron
title: "Paneron: a platform for structured registers with full history"
description: "Paneron is a desktop platform for structured registers and datasets — browse, edit, and publish reference data with full history."
---

Reference data is commonly maintained in spreadsheets and republished in
bespoke databases, and both approaches lose the same thing: the history
through which the data changed. A register maintained by a standards committee
is a living record, and its platform should treat provenance and history as
features rather than audit obligations.

Paneron is a desktop platform for
structured registers and datasets. It supports browsing, editing, and
publishing of reference data with full history, organized by item and annex,
and its extension system carries the domain logic: built extension packages
can be loaded locally, or retrieved from the registry when a project requests
them.

Paneron is developed in the open under the paneron organization; the
desktop distribution and the documentation are published on this site.

## The cost of a register without history

A register is a managed collection of information; a register item is a unit
of information in that register, with an identifier. Those are ISO 19135's
definitions, quoted in the Paneron CLI specification, and "managed" is the
part a spreadsheet cannot do. When the register lives in a workbook, the
identifier is a cell value, an item's status is a colour or a column, and the
question of who changed this, when, and on whose authority has no answer
inside the file at all. Republishing the workbook into a database answers
the query and loses the rest: the database holds the current state, and the
sequence of decisions that produced it survives — if at all — in an export
nobody can diff.

Two consequences follow, and both are worse than they sound. The register
cannot be reviewed properly, because a change proposal becomes a document
*about* the data rather than a change *in* the data, so a reviewer compares
two attachments by eye. And the register cannot be forked: two groups that
disagree about an item's wording cannot each hold a branch and reconcile
later, because there is no branch — there is only the current file, and
whoever holds it.

Paneron starts from the opposite assumption. The register is a repository,
the item is the unit of change, and the history is the record of the
register's decisions rather than an audit trail attached afterwards.

## What Paneron is

Paneron is a desktop application for structured data — the host application
describes itself as a structured data editor and viewer — and its subject is
the register: collections of items with identifiers, statuses, classes, and a
change history. This site's summary of the ambition is one line: to simplify
collaborative structured data editing.

Three parts make up the platform. The host application opens a repository,
keeps a working copy of it on your machine, and provides the browsing,
editing and publishing surface. The extension carries the domain: what the
items of *this* register are, which fields they have, how they are displayed
and edited. And the register model — ISO 19135 as Paneron implements it —
defines what a register, a register item, a concept class and a register
item class are, so that two extensions can agree on the shape of the data.

History is not bolted on the side. A working copy is a Git repository — the
application's repository handling insists on it — so every edit carries the
version-control semantics a repository already has: a diff, an author, a
branch. The desktop application is the editor on top of that.

## How it works

### The host application and the extension

An extension is an npm package. Its entry file has a default export whose
shape depends on the thread it is loaded in: an empty object in Electron's
main thread and, in the renderer thread, a promise that resolves to an
object with a single property, `repositoryView` — the React component
responsible for displaying and manipulating the structured registry data.
The extension does not build an application; Paneron hands it the facilities
for reading and updating repository data as props, and the extension supplies
the views.

The convention is deliberately narrow, because the alternative is every
register project writing its own editor. Extensions are published on npm
under the `@riboseinc` scope, named `@riboseinc/paneron-extension-<name>`,
and the host retrieves the version a project requests. During development
the registry can be bypassed: Paneron's settings window takes directories of
built extension packages and will load the versions found there whenever the
matching extension is requested. That is how an extension that is not
published — because it is private — or a version newer than the published one
gets tested.

Tooling exists so the first extension is not written from scratch: there is
a basic extension template, a registry extension template built on registry
kit, and a set of published extensions in the paneron organization to read.

### Registers, items, and the file layout

The register model follows ISO 19135. A register has metadata — an
identifier, a name, an owner, a manager, a creation date — and two pairs of
classes and instances: concept classes with concept instances, and register
item classes with register item instances. The concept is the unit of
knowledge; the register item is the version of it the register manages,
carrying its own identifier, its status, a publication date, and a reference
back to the concept it represents.

The specification's worked example makes the split concrete. A
units-of-measure register declares a concept class for a unit of measure —
an identifier and a name — and a register item class for a *version* of
that concept, which adds a version identifier, a symbol, the quantity
measured, a publication date, a status drawn from draft, published and
retired, and a reference to the concept it represents. The concept is
"meter"; the item is version 1.0 of meter, published on a date, carrying
the symbol "m". Two items can therefore share one concept, and a reader of
the register can tell a retired version from the current one without
reading any prose.

Registry kit, the library underneath the registry extensions, defines how
that model is expressed on disk: as a collection of YAML files. The
register's storage is plain text and readable — a metadata file and
directories of class definitions and instances — so the same repository can
be read by the desktop application, by a command-line tool, and by a script.

An extension built on registry kit does not write a repository view from
scratch. It imports the registry view component and hands it a configuration
of the item classes the register supports: a machine-readable class
identifier, which is also the name of the directory that class's items live
in; a human-readable class title and any alternative names; a description;
default values for item data; an item sorter; validation and sanitization
functions; and the React components that display an item, edit it, and list
it. Registry kit handles the general shape of a register — item identifiers,
statuses, the change request flow — and the low-level interaction with
repository files. The extension's responsibility shrinks to the parts that
are specific to its item classes.

### History, working copies, and change requests

The application's unit of work is the working copy: a local copy of the
register repository with a configured remote and author information, which
can be made private, deleted, or cloned again from the repository settings
screen. Edits happen in the working copy, and publishing is a repository
operation rather than a file export. The navigation shows which working copy
you are in, because in a collaborative register that is the first question
anyone asks.

Change requests are part of the register model rather than a convention
outside it: registry kit handles the change request flow together with item
identifiers and statuses, so a proposal to add or amend an item is an object
the register knows about, with the same history as the items it would
change. The newest desktop release's own notes are about exactly this
surface — an extra confirmation prompt when deleting a local working copy,
phrasing updates in the repository settings pane, and a fix for a flashing
scrollbar in the proposal changelist view.

## What exists today

### The desktop distribution

The desktop application ships as Paneron Desktop. Releases are built by
continuous integration and attached to a GitHub release draft whose tag
matches the version in `package.json`; the draft is published only after the
attached artifacts have been tested. A release carries an installer and a
portable executable for Windows, a disk image for macOS, and a snap for
Ubuntu Linux.

This site's front page is generated from those releases. The build reads the
latest two releases of the host application's repository, renders the first
block of each release's notes as HTML, and passes the release assets to a
small client island that detects the visitor's operating system and offers
the matching download — so the download button on this page is derived from
the release, not hand-maintained.

### The extension ecosystem

The organization holds the extensions that made the platform worth building:
a generic registry extension, where the register item classes and schemas are
configured; the ISO Geodetic Registry extension; extensions for the ICS code
registry and for IEC 60417 graphical symbols; an address-profile extension
for ISO 19160-6; a registry extension for the Written Language Conversion
System of ISO 24229; a glossarist extension; a management-systems kit; and an
extension for authoring documentation sites. Alongside them sit the libraries
the extensions share — registry kit for the ISO 19135 register model, and
extension kit for the extension contract — plus the sample repositories and
data-conversion tools that feed them.

### The tooling around the register

A register only a desktop application can read is a register held hostage by
its editor, so the organization also maintains the pieces that keep the data
portable: a specification of the Paneron register data format, a Ruby gem for
accessing Paneron-based register data, a command-line tool for managing
register items in a Paneron-compatible repository, a static site builder that
turns a registry-kit dataset into a website, and GitHub actions that process
repository updates and build dataset sites.

The command-line tool is specified as RS 5002, which describes both a direct
command mode and an interactive prompt mode — the commands are identical
either way — and a storage layout of plain text files in a register root.

## Getting started

For a register's editors, the entry point is the download on this site: the
front page offers the build for your operating system, and each release page
carries the full set of artifacts with the release notes.

For an extension author the path is short, and the templates do most of it.
Create a repository from the basic extension template, or from the registry
extension template when the data is an ISO 19135 register; build it; then add
the build output directory to Paneron's settings as a local extension package
and open a relevant dataset to test it. The registry kit route is the one to
take for register data: configure the item classes and provide the item
views, and let the kit handle identifiers, statuses and the change request
flow.

Publishing an extension means publishing an npm package under the
`@riboseinc` scope in the `paneron-extension-<name>` form the host expects.
The release discipline of the host application is worth copying: continuous
integration attaches the platform artifacts to a release draft, the draft is
tested as it will ship, and only then is the release marked published.

## Status, honestly stated

Paneron is a working platform with an explicit edge, and the project does not
pretend otherwise. The registry kit documentation says plainly that it is
under active development and that some of its features may be incomplete; the
site builder describes itself as not production ready and under development;
and the command-line tool's installation instructions are still to be
written, even though its behaviour is specified.

The host application's testing posture is documented too: the automated test
suite currently runs on macOS only, against a compiled and built application,
which makes it slow to run. The release process compensates with a human
gate — the artifacts attached to a release draft are tested before the draft
is published — but that is a gate, not a suite.

Two conventions are current rather than permanent: extension packages must
today be published on npm under the `@riboseinc` scope, and registry kit's
data model is the ISO 19135 register expressed as YAML files. Both are the
kind of decision a growing platform revisits, and the documentation marks
them as the current rule rather than the final one.

## Where to read next

The desktop application and its releases are at
[github.com/paneron/paneron](https://github.com/paneron/paneron). The
extension contract is documented in the
[Paneron developer documentation](https://github.com/paneron/developer-paneron.github.io)
sources, which cover extension basics and registry kit; the register data
format and the command-line interface are specified in the
[Paneron specifications](https://github.com/paneron/docs) repository, built
with Metanorma and published at
[paneron.github.io/docs](https://paneron.github.io/docs/). The extensions,
the kits and the surrounding tooling are all under the
[paneron organization](https://github.com/paneron).
