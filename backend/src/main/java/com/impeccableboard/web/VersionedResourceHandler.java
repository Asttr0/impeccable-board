package com.impeccableboard.web;

import jakarta.faces.application.Resource;
import jakarta.faces.application.ResourceHandler;
import jakarta.faces.application.ResourceHandlerWrapper;
import jakarta.faces.application.ResourceWrapper;

/**
 * Adds a per-deploy stamp to every Faces resource URL (css/ready.css, js/page.js, ...).
 * Their URLs never change otherwise, so a browser or a caching tunnel could keep serving
 * last deploy's file next to this deploy's page.
 */
public class VersionedResourceHandler extends ResourceHandlerWrapper {
    static final String STAMP = BuildBean.STAMP;

    public VersionedResourceHandler(ResourceHandler wrapped) {
        super(wrapped);
    }

    @Override
    public Resource createResource(String resourceName, String libraryName) {
        return stamp(super.createResource(resourceName, libraryName));
    }

    @Override
    public Resource createResource(String resourceName, String libraryName, String contentType) {
        return stamp(super.createResource(resourceName, libraryName, contentType));
    }

    private static Resource stamp(Resource resource) {
        if (resource == null) return null;
        return new ResourceWrapper(resource) {
            @Override
            public String getRequestPath() {
                String path = super.getRequestPath();
                return path + (path.contains("?") ? "&" : "?") + "v=" + STAMP;
            }
        };
    }
}
