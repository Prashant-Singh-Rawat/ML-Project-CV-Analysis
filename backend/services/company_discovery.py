"""
company_discovery.py — Dynamic Worldwide Company Search

Queries live public company & ATS endpoints without restricting results to a
hardcoded static company array:
  1. SQLite / In-Memory TTL cache (24h)
  2. Clearbit Autocomplete public JSON endpoint (worldwide companies & domains)
  3. Live Greenhouse & Lever ATS board verification for queried slug
  4. Optional JSearch (JSEARCH_API_KEY / RAPIDAPI_JSEARCH_KEY) & Adzuna when set
"""

from __future__ import annotations

import asyncio
import os
import re
from typing import Any

import httpx

from services.cache_db import cache_get, cache_search_prefix, cache_set
from utils.logger import logger


def slug_variants(company_name: str) -> list[str]:
    """Generate clean ATS board slug candidates dynamically from user text."""
    clean = re.sub(
        r"\b(inc|llc|ltd|corp|co|technologies|tech|labs|ai)\b\.?",
        "",
        (company_name or "").lower(),
    ).strip()
    compact = re.sub(r"[^a-z0-9]", "", (company_name or "").lower())
    hyphen = re.sub(r"[^a-z0-9]+", "-", (company_name or "").lower()).strip("-")
    base_compact = re.sub(r"[^a-z0-9]", "", clean)
    candidates = [x for x in (compact, base_compact, hyphen) if x and len(x) >= 2]
    return list(dict.fromkeys(candidates))


async def _query_clearbit(query: str) -> list[dict[str, Any]]:
    try:
        async with httpx.AsyncClient(timeout=3.5) as client:
            resp = await client.get(
                "https://autocomplete.clearbit.com/v1/companies/suggest",
                params={"query": query},
                headers={"User-Agent": "TonyCV/2.0"},
            )
            if resp.status_code == 200:
                data = resp.json()
                out = []
                for item in data if isinstance(data, list) else []:
                    name = (item.get("name") or "").strip()
                    if name:
                        out.append(
                            {
                                "name": name,
                                "domain": item.get("domain") or "",
                                "logo": item.get("logo") or "",
                                "source": "clearbit",
                            }
                        )
                return out
    except Exception as exc:
        logger.info("Clearbit company search skipped", extra={"error": str(exc)})
    return []


async def _probe_ats_company(query: str) -> list[dict[str, Any]]:
    """Dynamically check whether query corresponds to an active Greenhouse or Lever job board."""
    slugs = slug_variants(query)
    if not slugs:
        return []

    found: list[dict[str, Any]] = []
    title_name = query.strip().title() if query.strip().islower() else query.strip()

    async with httpx.AsyncClient(timeout=3.5) as client:
        for slug in slugs[:2]:
            gh_url = (
                f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=false"
            )
            try:
                r = await client.get(gh_url)
                if r.status_code == 200:
                    jobs = r.json().get("jobs") or []
                    if jobs:
                        found.append(
                            {
                                "name": title_name,
                                "domain": f"{slug}.com",
                                "source": "greenhouse",
                                "open_roles_count": len(jobs),
                                "ats_token": slug,
                            }
                        )
                        return found
            except Exception:
                pass

            lv_url = f"https://api.lever.co/v0/postings/{slug}?mode=json&limit=5"
            try:
                r = await client.get(lv_url)
                if r.status_code == 200:
                    jobs = r.json()
                    if isinstance(jobs, list) and jobs:
                        found.append(
                            {
                                "name": title_name,
                                "domain": f"{slug}.com",
                                "source": "lever",
                                "open_roles_count": len(jobs),
                                "ats_token": slug,
                            }
                        )
                        return found
            except Exception:
                pass

    return found


async def _query_job_apis_for_companies(query: str) -> list[dict[str, Any]]:
    """Discover employers dynamically from JSearch or Adzuna if configured in .env."""
    results: list[dict[str, Any]] = []
    jsearch_key = os.getenv("JSEARCH_API_KEY") or os.getenv("RAPIDAPI_JSEARCH_KEY")
    if jsearch_key:
        try:
            async with httpx.AsyncClient(timeout=4.5) as client:
                resp = await client.get(
                    "https://jsearch.p.rapidapi.com/search",
                    headers={
                        "X-RapidAPI-Key": jsearch_key,
                        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
                    },
                    params={"query": f"{query} software jobs", "num_pages": "1"},
                )
                if resp.status_code == 200:
                    seen = set()
                    for job in resp.json().get("data") or []:
                        emp = (job.get("employer_name") or "").strip()
                        if emp and emp.lower() not in seen:
                            seen.add(emp.lower())
                            results.append(
                                {"name": emp, "domain": "", "source": "jsearch"}
                            )
        except Exception:
            pass

    adzuna_id = os.getenv("ADZUNA_APP_ID")
    adzuna_key = os.getenv("ADZUNA_APP_KEY")
    if adzuna_id and adzuna_key and not results:
        try:
            async with httpx.AsyncClient(timeout=4.5) as client:
                resp = await client.get(
                    "https://api.adzuna.com/v1/api/jobs/us/search/1",
                    params={
                        "app_id": adzuna_id,
                        "app_key": adzuna_key,
                        "what": query,
                        "results_per_page": 8,
                    },
                )
                if resp.status_code == 200:
                    seen = set()
                    for job in resp.json().get("results") or []:
                        emp = (job.get("company", {}).get("display_name") or "").strip()
                        if emp and emp.lower() not in seen:
                            seen.add(emp.lower())
                            results.append(
                                {"name": emp, "domain": "", "source": "adzuna"}
                            )
        except Exception:
            pass

    return results


async def search_companies(query: str, limit: int = 10) -> dict[str, Any]:
    """
    Search worldwide companies dynamically via live APIs & SQLite TTL cache.
    Never rejects unknown companies: returns matching live results plus cache hits.
    """
    q = (query or "").strip()
    if len(q) < 1:
        return {"query": "", "companies": [], "source": "empty"}

    cache_key = q.lower()
    cached = cache_get("company_search", cache_key)
    if cached is not None:
        return {"query": q, "companies": cached[:limit], "source": "cache"}

    if os.getenv("TESTING", "").lower() in ("true", "1"):
        return {
            "query": q,
            "companies": [{"name": q, "domain": "", "source": "custom"}],
            "source": "testing",
        }

    clearbit_items, ats_items, api_items = await asyncio.gather(
        _query_clearbit(q),
        _probe_ats_company(q),
        _query_job_apis_for_companies(q),
        return_exceptions=False,
    )

    merged: list[dict[str, Any]] = []
    seen_names: set[str] = set()

    # Prioritize ATS-verified boards, then JSearch/Adzuna, then Clearbit worldwide matches
    for bucket in (ats_items, api_items, clearbit_items):
        for item in bucket:
            key = item["name"].strip().lower()
            if key and key not in seen_names:
                seen_names.add(key)
                merged.append(item)

    # Offline fallback from previously cached searches if external calls returned nothing
    if not merged:
        prefix_hits = cache_search_prefix("company_search", cache_key, limit=3)
        for batch in prefix_hits:
            if isinstance(batch, list):
                for item in batch:
                    if (
                        isinstance(item, dict)
                        and q.lower() in str(item.get("name", "")).lower()
                    ):
                        key = item["name"].strip().lower()
                        if key not in seen_names:
                            seen_names.add(key)
                            merged.append({**item, "source": "cache"})

    result_list = merged[:limit]
    if result_list:
        cache_set("company_search", cache_key, result_list, ttl_seconds=86400)

    return {
        "query": q,
        "companies": result_list,
        "source": "live" if (ats_items or api_items or clearbit_items) else "fallback",
    }
