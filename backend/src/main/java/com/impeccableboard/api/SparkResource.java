package com.impeccableboard.api;

import com.impeccableboard.spark.Spark;
import com.impeccableboard.spark.SparkCatalog;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

import java.util.List;
import java.util.Map;

/** Idea sparks for the solo step. The notebook loads them once and shuffles locally. */
@Path("sparks")
@Produces(MediaType.APPLICATION_JSON)
public class SparkResource {
    public record Sparks(Map<String, List<String>> kinds, List<Spark> sparks) {
    }

    @Inject
    SparkCatalog catalog;

    @GET
    public Sparks all() {
        return new Sparks(SparkCatalog.KINDS, catalog.all());
    }
}
