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
    private final String stamp = Long.toString(System.currentTimeMillis(), 36);

    public String getStamp() {
        return stamp;
    }
}
