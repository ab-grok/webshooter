design:

    philosophy:

        - mobile_first
        - highly_interactive
        - visually_alive
        - motion_driven
        - modern
        - tactile

    priorities:

        - interaction_feedback
        - visual_delight
        - responsiveness
        - readability
        - accessibility

layout:

    mobile_first: true

    requirements:

        - design_for_mobile_before_desktop
        - prevent_horizontal_overflow
        - event_listeners_support_touch_interactions
        - support_responsive_scaling

interaction:

    philosophy:

        - every_interaction_should_feel_responsive
        - important_actions_should_have_visual_feedback
        - transitions_should_communicate_state_changes
        - interfaces_should_feel_alive

motion:

    prefer_framer_motion: true

    philosophy:

        - expressive
        - satisfying

    framer_motion_preferences:

        - spring_based_motion
        - scale_transitions
        - opacity_transitions
        - shared_element_transitions
        - animated_state_feedback

    avoid:

        - motion_without_purpose
        - jarring_transitions

surfaces:

    preferences:

        - glassmorphism
        - layered_depth
        - glow_effects
        - soft_blur
        - visual_separation

loading_states:

    prefer_skeleton_placeholders:true
    reuse_tailwind_progressive_loading_utilities_in_skeleton_components:true

typography:

    philosophy:

        - modern
        - high_readability
        - premium_look

accessibility:

    requirements:

        - keyboard_accessible
        - maintain_readable_contrast
        - maintain_mobile_usability
        - support_reduced_motion_when_possible

implementation:

    source_of_truth:

        - colours: globals.css
        - typography: globals.css
        - design_tokens: globals.css
        - animations: globals.css
