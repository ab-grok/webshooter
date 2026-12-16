project:

    name: WebShooter

setup:

    framework: Next.js_v16.2
    components: typescript_enabled

principles:

    preserve_backend_behaviour: true
    prefer_modification_over_rewrites: true
    maintain_typescript_strict_typing: true

dependency_policy:

    avoid_unnecessary_dependencies: true
    allow_productive_dependencies: true

workflow:

    before_implementation:
        - explain_significant_changes

documentation:

    change_overview:
    required: true

    change_documentation:
    in_same_script

    format: |
      /**
       * Changes:
       * - Added optimistic React Query cache update.
       * - Added note hydration protection.
       * - Refactored note mutation.
       */

    AI_generated_code_block_comments:
    required: true

    explain:
        - functionality
        - reasoning
        - edge_cases

    example: |
      // What: Prevent duplicate hydration.
      // Why: React Query refresh could overwrite active user edits.
      // Edge Case: Query refresh while typing.

Component_and_module_implementation_strategy:

    prefer:
        - conventional_code_practices
        - established_libraries
        - shadcn_components
        - react_query
        - zod

    avoid:
        - reinventing_existing_solutions
        - building_custom_replacements_for_mature_libraries

performance:

    requirements:

        - minimise_rerenders
        - avoid_unnecessary_useEffect_usage
        - debounce_network_operations
        - memoise_when_beneficial

required_files:

    styling:

        - STYLES.md

instructions:

        - Read_AGENTS.md_before_performing_code_changes: true
        - Read_STYLES.md_before_frontend_work: true
        - Respect_both_files_throughout_implementation: true

acceptance_criteria:

    code_validation
        - perform_lint_checks_on_edited_scripts: true
        - run_typescript_no_Emit_on_editied_scripts: true
        - run_build_on_code_completion: true

    perform_code_validation_before_reporting_as_complete: true

    report_code_validation_results: true
