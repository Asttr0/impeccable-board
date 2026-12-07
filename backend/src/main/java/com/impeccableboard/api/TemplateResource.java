package com.impeccableboard.api;

import com.impeccableboard.template.CanvasTemplate;
import com.impeccableboard.template.TemplateCatalog;
import jakarta.inject.Inject;
import jakarta.json.JsonArray;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

import java.util.List;

/** Canvas templates: the list, and each one's element skeletons laid out from (0, 0). */
@Path("templates")
@Produces(MediaType.APPLICATION_JSON)
public class TemplateResource {
    @Inject
    TemplateCatalog catalog;

    @GET
    public List<CanvasTemplate> all() {
        return catalog.all();
    }

    @GET
    @Path("{id}")
    public JsonArray skeletons(@PathParam("id") String id) {
        return catalog.skeletons(id).orElseThrow(NotFoundException::new);
    }
}
