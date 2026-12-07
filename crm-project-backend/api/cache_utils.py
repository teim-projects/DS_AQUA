"""Safe cache helpers that degrade gracefully when Redis is unavailable."""

import time
from django.core.cache import cache

_REDIS_RETRY_AFTER_TS = 0.0


def _redis_temporarily_disabled():
    return time.monotonic() < _REDIS_RETRY_AFTER_TS


def _mark_redis_unavailable():
    global _REDIS_RETRY_AFTER_TS
    _REDIS_RETRY_AFTER_TS = time.monotonic() + 60.0


def safe_cache_get(key, default=None):
    if _redis_temporarily_disabled():
        return default
    try:
        val = cache.get(key)
        return default if val is None else val
    except Exception:
        _mark_redis_unavailable()
        return default


def safe_cache_set(key, value, timeout=300):
    if _redis_temporarily_disabled():
        return
    try:
        cache.set(key, value, timeout=timeout)
    except Exception:
        _mark_redis_unavailable()


def safe_cache_delete(*keys):
    if _redis_temporarily_disabled():
        return
    try:
        for key in keys:
            cache.delete(key)
    except Exception:
        _mark_redis_unavailable()


def get_product_name_map_cached(timeout=300):
    """Return a cached {product_id: product_name} mapping."""
    cache_key = "crm:product_name_map:v1"
    cached = safe_cache_get(cache_key)
    if isinstance(cached, dict):
        return cached

    from product_management.models import Product

    prod_map = {
        p_id: p_name
        for p_id, p_name in Product.objects.values_list("id", "name")
    }
    safe_cache_set(cache_key, prod_map, timeout=timeout)
    return prod_map
