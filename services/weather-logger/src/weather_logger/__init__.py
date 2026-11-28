"""Astral weather logger: snapshots forecasts from several providers for later model training."""

__version__ = "0.1.0"

# Bump when the shape of a stored record changes, so the training pipeline can branch on it.
RECORD_SCHEMA_VERSION = 1
