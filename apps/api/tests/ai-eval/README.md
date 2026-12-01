# Screen relevance evaluation

The automated M4-01 tests use synthetic inputs and a mock transport. They check the prompt, schema, retries, quota and privacy boundaries, **not** model accuracy or an account's actual retention settings.

Before enabling a real model or changing the prompt:

1. The deployment owner verifies the selected account, endpoint and model support transient processing on success and failure, with training disabled. Keep the dated evidence in deployment records. Do not enable real dispatch until verified.
2. Use the approved set of **30 labeled screen cases** held outside Git. Use only authorized evaluation material. Never collect production session frames to build the set; do not attach images, prompts, tab context, raw model responses or credentials to a PR.
3. Exercise the selected model and versioned prompt against those cases. Compare relevance, category and reason code with the expected labels; review high-confidence false positives and ambiguous cases. Include a multi-task example where a non-current selected task is relevant.
4. Record the model, prompt version, evaluation date, counts by expected/observed relevance, number of high-confidence errors and review decision. Report only aggregates and opaque fixture IDs. Record an unexecuted evaluation as **not run**; passing mocked checks is not a substitute.

See [AI architecture](../../../../docs/architecture/ai.md). The planner's document evaluation is a separate Phase 3 task.
