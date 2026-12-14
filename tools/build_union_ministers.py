#!/usr/bin/env python3
"""
Union Ministers Seed Builder for Parishkar.
Outputs structured, source-cited Union Minister records for public.ministers.
"""
import json
import sys

UNION_MINISTERS_SEED = [
    {
        "name": "Narendra Modi",
        "portfolio": "Prime Minister; Ministry of Personnel, Public Grievances and Pensions",
        "party": "BJP",
        "constituency": "Varanasi",
        "rti_portal_url": "https://rtionline.gov.in/",
        "source_url": "https://www.india.gov.in/my-government/whos-who/council-ministers",
    },
    {
        "name": "Amit Shah",
        "portfolio": "Ministry of Home Affairs; Ministry of Cooperation",
        "party": "BJP",
        "constituency": "Gandhinagar",
        "rti_portal_url": "https://rtionline.gov.in/",
        "source_url": "https://www.india.gov.in/my-government/whos-who/council-ministers",
    },
    {
        "name": "Nirmala Sitharaman",
        "portfolio": "Ministry of Finance; Ministry of Corporate Affairs",
        "party": "BJP",
        "constituency": "Rajya Sabha (Karnataka)",
        "rti_portal_url": "https://rtionline.gov.in/",
        "source_url": "https://www.india.gov.in/my-government/whos-who/council-ministers",
    },
]


if __name__ == "__main__":
    json.dump(UNION_MINISTERS_SEED, sys.stdout, indent=2)
    print()
