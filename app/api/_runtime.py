"""Temporary compatibility bridge for extracting Handler mixins incrementally.

Endpoint modules receive the existing server dependency namespace once at startup.
This avoids circular imports while the remaining services are moved into app/.
"""
def bind_api_globals(namespace, *modules):
    for module in modules:
        module.__dict__.update(namespace)
