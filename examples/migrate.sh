#!/usr/bin/env bash
# Migrate all published Intercom articles to a local HelpNest instance.
#
# 1. Do a dry run first to verify what will be migrated:
#
#   INTERCOM_ACCESS_TOKEN=your_token \
#   HELPNEST_URL=https://help.yourcompany.com \
#   HELPNEST_API_KEY=hn_your_api_key \
#     npx helpnest-intercom migrate --dry-run
#
# 2. Run the real migration:

INTERCOM_ACCESS_TOKEN=your_token \
HELPNEST_URL=https://help.yourcompany.com \
HELPNEST_API_KEY=hn_your_api_key \
  npx helpnest-intercom migrate
