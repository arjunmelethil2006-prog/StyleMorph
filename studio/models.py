from django.db import models

class Hairstyle(models.Model):
    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=80)
    headline = models.CharField(max_length=160)
    top = models.CharField(max_length=140)
    sides = models.CharField(max_length=140)
    finish = models.CharField(max_length=160)
    shapes = models.JSONField(default=list)
    textures = models.JSONField(default=list)
    lengths = models.JSONField(default=list)
    upkeep = models.CharField(max_length=12)
    position = models.PositiveSmallIntegerField(default=0)
    class Meta:
        ordering = ("position","name")
