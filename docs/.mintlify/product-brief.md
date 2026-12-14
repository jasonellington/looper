# Product brief

## Description
Looper is an open-source AI caddie. It normalizes launch monitor data into one format and answers on-course questions (how far a shot plays, how far you hit each club, what to hit) through a TypeScript library, a self-hosted REST API, and an MCP server.

## Primary audience
Golfers who own a launch monitor or simulator and are comfortable running a command or two, and developers building golf apps or sim integrations. Assumption: early users are technical golfers; non-technical golfers reach it through an MCP client like Claude.

## Jobs to be done
1. Connect the MCP server to an AI assistant and get a club recommendation from real numbers.
2. Import a launch monitor session and see real carry per club.
3. Call the API from an app to simulate shots or calculate plays-like distance.
4. Contribute an importer for a new launch monitor.

## Motivation
Every launch monitor exports data in a different format, and the data rarely leaves the session screen. Looper gives that data one shape and puts it in front of the tools golfers already use, including AI assistants.
