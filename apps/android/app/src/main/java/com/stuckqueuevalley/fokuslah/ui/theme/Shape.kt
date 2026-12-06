package com.stuckqueuevalley.fokuslah.ui.theme

import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.ui.unit.dp

object FokuslahRadii {
    val Card = 28.dp
    val Panel = 32.dp
    val Tile = 22.dp
    val Input = 18.dp
}

val FokuslahShapes = Shapes(
    extraSmall = RoundedCornerShape(12.dp),
    small = RoundedCornerShape(FokuslahRadii.Input),
    medium = RoundedCornerShape(FokuslahRadii.Tile),
    large = RoundedCornerShape(FokuslahRadii.Card),
    extraLarge = RoundedCornerShape(FokuslahRadii.Panel),
)

val FokuslahPillShape = CircleShape
