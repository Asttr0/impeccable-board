package com.impeccableboard.api;

import com.impeccableboard.kit.KitCatalog;
import com.impeccableboard.kit.ProjectKit;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

import java.util.List;

/** Built-in project kits as JSON (public templates, no notebook content). */
@Path("kits")
@Produces(MediaType.APPLICATION_JSON)
public class KitResource {
    @Inject
    KitCatalog kits;

    @GET
    public List<ProjectKit> all() {
        return kits.getAll();
    }

    @GET
    @Path("{id}")
    public ProjectKit one(@PathParam("id") String id) {
        return kits.find(id).orElseThrow(NotFoundException::new);
    }
}
