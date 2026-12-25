# Historical QA evidence

These are measurements from earlier candidate builds, not current acceptance results or fixtures required by the game. They are kept as raw evidence; frame timings should only be compared when browser, hardware, resolution, route, weather, input and sample length match.

- [layout/](layout/): five reports for the earlier directory migration: catalogue/physics, rendered scene comparison, subpath garage navigation and the two desktop GPU smoke runs. [Experiment notes](../../REPOSITORY-LAYOUT.md).
- [v98/](v98/): six reports for vehicle GPU effects, driving metrics, landforms, startup and two desktop smoke runs. The `pre-rsi2` sample was a **preliminary** measurement; it is not another current release result. [Scope and interpretation](../../V98-HANDOFF-CHANGES.md) · [subsequent validation](../../V98-RSI.md).

For fresh checks see [the test guide](../../../tests/README.md). Write captures and machine-specific results to a separate output folder; do not overwrite these baselines.
