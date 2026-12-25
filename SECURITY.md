# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security vulnerability. Send a private report to the repository maintainer through GitHub Security Advisories or the maintainer contact listed on the repository profile.

Include the affected version or commit, the operating system, reproduction steps, impact, and a minimal proof of concept. Remove API keys, tokens, private project files, and other credentials from the report.

## Scope

Orava starts user-installed agent CLIs and can expose project prompts and files to those providers. Reports about IPC validation, preload exposure, renderer sandboxing, child-process argument handling, project-path validation, data leakage, and unsafe permission behavior are especially important.

## Response

The maintainer will acknowledge a report when practical, reproduce it in a clean profile, and coordinate a fix or mitigation. Please allow time for a fix before public disclosure.
