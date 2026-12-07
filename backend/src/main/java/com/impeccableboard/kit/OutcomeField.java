package com.impeccableboard.kit;

import java.io.Serializable;

/** One field of the plan step, e.g. "Our big idea". Mutable so Faces can bind the kit editor to it. */
public class OutcomeField implements Serializable {
    private String id;
    private String label;
    private String placeholder;
    private boolean required;

    public OutcomeField() {
    }

    public OutcomeField(String id, String label, String placeholder, boolean required) {
        this.id = id;
        this.label = label;
        this.placeholder = placeholder;
        this.required = required;
    }

    public OutcomeField copy() {
        return new OutcomeField(id, label, placeholder, required);
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getPlaceholder() { return placeholder; }
    public void setPlaceholder(String placeholder) { this.placeholder = placeholder; }
    public boolean isRequired() { return required; }
    public void setRequired(boolean required) { this.required = required; }
}
