package com.impeccableboard.web;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Named;

/**
 * A stamp that changes on every deploy. The canvas script and styles keep fixed file
 * names, so pages add this stamp to their URLs and a browser never runs an old canvas
 * against a new server.
 */
@Named("build")
@ApplicationScoped
public class BuildBean {
    /** Fixed when the application loads, so it changes on every deploy. */
    static final String STAMP = Long.toString(System.currentTimeMillis(), 36);

    public String getStamp() {
        return STAMP;
    }
}
